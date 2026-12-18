using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using ProjectHub.Application.Interfaces;
using ProjectHub.Infrastructure.Persistence;
using StackExchange.Redis;

namespace ProjectHub.Infrastructure.Security;

/// <summary>
/// Validates access token sessions, security stamps, and user active state.
/// Uses Redis revocation cache + short-lived in-memory validation cache when running against PostgreSQL.
/// </summary>
public class SessionSecurityService : ISessionSecurityService
{
    private static readonly TimeSpan ValidationCacheTtl = TimeSpan.FromSeconds(15);
    private readonly ProjectHubDbContext _context;
    private readonly ITenantContext? _tenantContext;
    private readonly IHostEnvironment _environment;
    private readonly IConnectionMultiplexer? _redis;
    private readonly IMemoryCache? _memoryCache;
    private readonly ILogger<SessionSecurityService> _logger;

    public SessionSecurityService(
        ProjectHubDbContext context,
        IHostEnvironment environment,
        ILogger<SessionSecurityService> logger,
        IConnectionMultiplexer? redis = null,
        ITenantContext? tenantContext = null,
        IMemoryCache? memoryCache = null)
    {
        _context = context;
        _environment = environment;
        _logger = logger;
        _redis = redis;
        _tenantContext = tenantContext;
        _memoryCache = memoryCache;
    }

    public async Task<(bool IsValid, string? FailureReason)> ValidateAccessTokenAsync(ClaimsPrincipal principal, CancellationToken cancellationToken = default)
    {
        var userIdRaw = principal.FindFirst(ClaimTypes.NameIdentifier)?.Value ?? principal.FindFirst("sub")?.Value;
        if (!Guid.TryParse(userIdRaw, out var userId))
        {
            return (false, "Missing user identifier claim.");
        }

        var sid = principal.FindFirst("sid")?.Value;
        var tokenStamp = principal.FindFirst("security_stamp")?.Value;

        if (string.IsNullOrWhiteSpace(sid) && !_environment.IsDevelopment())
        {
            return (false, "Missing session identifier claim.");
        }

        if (_tenantContext != null &&
            !_tenantContext.HasTenant &&
            Guid.TryParse(principal.FindFirst("college_id")?.Value, out var claimCollegeId))
        {
            _tenantContext.CollegeId = claimCollegeId;
        }

        if (!string.IsNullOrWhiteSpace(sid))
        {
            var tokenRole = principal.FindFirst("role")?.Value ?? principal.FindFirst(ClaimTypes.Role)?.Value;
            var tokenCoord = principal.FindFirst("is_coordinator")?.Value ?? string.Empty;
            var canUseMemoryCache = _memoryCache != null && _context.Database.IsNpgsql();
            var cacheKey = $"auth_valid:v1:{sid}:{userId:N}:{tokenStamp}:{tokenRole}:{tokenCoord}";

            if (canUseMemoryCache &&
                !_memoryCache!.TryGetValue($"auth_revoked_sid:{sid}", out _) &&
                !_memoryCache.TryGetValue($"auth_revoked_user:{userId:N}", out _) &&
                _memoryCache.TryGetValue(cacheKey, out bool cachedValid) &&
                cachedValid)
            {
                return (true, null);
            }

            // Run Redis revocation check and single joined User+Session DB query in parallel
            Task<bool> redisRevokedTask = Task.FromResult(false);
            if (_redis is { IsConnected: true })
            {
                redisRevokedTask = CheckRedisRevokedAsync(sid);
            }

            var sessionUser = await _context.UserSessions
                .IgnoreQueryFilters()
                .AsNoTracking()
                .Where(s => s.Id == sid && s.UserId == userId)
                .Join(
                    _context.Users.IgnoreQueryFilters().AsNoTracking(),
                    s => s.UserId,
                    u => u.Id,
                    (s, u) => new
                    {
                        s.IsRevoked,
                        s.ExpiresAtUtc,
                        UserIsActive = u.IsActive,
                        UserIsDeleted = u.IsDeleted,
                        UserIsActivated = u.IsActivated,
                        HasPassword = !string.IsNullOrWhiteSpace(u.PasswordHash),
                        u.SecurityStamp,
                        u.Role,
                        u.IsProjectCoordinator,
                        CollegeIsActive = u.College != null ? u.College.IsActive : true
                    })
                .FirstOrDefaultAsync(cancellationToken);

            if (await redisRevokedTask)
            {
                return (false, "Session has been revoked.");
            }

            if (sessionUser == null)
            {
                return (false, "Session is invalid or revoked.");
            }

            if (sessionUser.UserIsDeleted || !sessionUser.UserIsActive || (!sessionUser.UserIsActivated && !sessionUser.HasPassword))
            {
                return (false, "User account is inactive or deleted.");
            }

            if (sessionUser.Role != Domain.Enums.UserRole.SuperAdmin && !sessionUser.CollegeIsActive)
            {
                return (false, "Institutional tenant workspace is suspended.");
            }

            if (!string.Equals(sessionUser.SecurityStamp, tokenStamp, StringComparison.Ordinal))
            {
                return (false, "Credential security stamp has rotated. Please re-authenticate.");
            }

            if (sessionUser.IsRevoked || sessionUser.ExpiresAtUtc <= DateTime.UtcNow)
            {
                return (false, "Session is invalid or revoked.");
            }

            var tokenRoleCheck = principal.FindFirst("role")?.Value ?? principal.FindFirst(ClaimTypes.Role)?.Value;
            if (!string.Equals(tokenRoleCheck, sessionUser.Role.ToString(), StringComparison.OrdinalIgnoreCase))
            {
                return (false, "User role has changed. Please refresh your session.");
            }

            var tokenCoordCheck = principal.FindFirst("is_coordinator")?.Value;
            if (bool.TryParse(tokenCoordCheck, out var isCoordClaim) && isCoordClaim != sessionUser.IsProjectCoordinator)
            {
                return (false, "Coordinator authorization has changed. Please refresh your session.");
            }

            if (canUseMemoryCache)
            {
                var maxTtl = sessionUser.ExpiresAtUtc - DateTime.UtcNow;
                if (maxTtl > TimeSpan.Zero)
                {
                    var effectiveTtl = maxTtl < ValidationCacheTtl ? maxTtl : ValidationCacheTtl;
                    _memoryCache!.Set(cacheKey, true, effectiveTtl);
                }
            }

            return (true, null);
        }

        // Development synthetic test-minted JWT fallback (no sid)
        var user = await _context.Users
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Select(u => new
            {
                u.Id,
                u.IsActive,
                u.IsDeleted,
                u.Role,
                CollegeIsActive = u.College != null ? u.College.IsActive : true
            })
            .FirstOrDefaultAsync(u => u.Id == userId, cancellationToken);

        if (user == null)
        {
            if (_environment.IsDevelopment())
            {
                return (true, null);
            }
            return (false, "User account not found.");
        }

        if (user.IsDeleted || !user.IsActive)
        {
            return (false, "User account is inactive or deleted.");
        }

        if (user.Role != Domain.Enums.UserRole.SuperAdmin && !user.CollegeIsActive)
        {
            return (false, "Institutional tenant workspace is suspended.");
        }

        return (true, null);
    }

    private async Task<bool> CheckRedisRevokedAsync(string sid)
    {
        if (_redis is not { IsConnected: true })
        {
            return false;
        }

        try
        {
            var db = _redis.GetDatabase();
            var revoked = await db.StringGetAsync($"revoked_sid:{sid}");
            return !revoked.IsNullOrEmpty;
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Redis revocation check failed for session {SessionId}; falling back to database.", sid);
            return false;
        }
    }

    public async Task MarkSessionActiveAsync(string sessionId, Guid userId, DateTime expiresAtUtc, CancellationToken cancellationToken = default)
    {
        _memoryCache?.Remove($"auth_revoked_sid:{sessionId}");
        _memoryCache?.Remove($"auth_revoked_user:{userId:N}");
        if (_redis is { IsConnected: true })
        {
            try
            {
                var db = _redis.GetDatabase();
                await db.KeyDeleteAsync($"revoked_sid:{sessionId}");
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Redis MarkSessionActive failed for {SessionId}", sessionId);
            }
        }
    }

    public async Task RevokeSessionAsync(string sessionId, string reason, CancellationToken cancellationToken = default)
    {
        var now = DateTime.UtcNow;
        var session = await _context.UserSessions.FirstOrDefaultAsync(s => s.Id == sessionId, cancellationToken);
        if (session != null && !session.IsRevoked)
        {
            session.IsRevoked = true;
            session.RevokedAtUtc = now;
            session.RevocationReason = reason;
        }

        var activeTokens = await _context.RefreshTokenRecords
            .Where(r => r.SessionId == sessionId && r.RevokedAtUtc == null)
            .ToListAsync(cancellationToken);

        foreach (var token in activeTokens)
        {
            token.RevokedAtUtc = now;
            token.RevocationReason = reason;
        }

        await CacheRevokedSessionAsync(sessionId, reason);
    }

    public async Task RevokeAllUserSessionsAsync(Guid userId, string? exceptSessionId, string reason, CancellationToken cancellationToken = default)
    {
        var now = DateTime.UtcNow;
        var sessions = await _context.UserSessions
            .Where(s => s.UserId == userId && !s.IsRevoked && (exceptSessionId == null || s.Id != exceptSessionId))
            .ToListAsync(cancellationToken);

        foreach (var s in sessions)
        {
            s.IsRevoked = true;
            s.RevokedAtUtc = now;
            s.RevocationReason = reason;
            _memoryCache?.Set($"auth_revoked_sid:{s.Id}", true, TimeSpan.FromMinutes(2));
            await CacheRevokedSessionAsync(s.Id, reason);
        }

        if (exceptSessionId == null)
        {
            _memoryCache?.Set($"auth_revoked_user:{userId:N}", true, TimeSpan.FromMinutes(2));
        }

        var sessionIds = sessions.Select(s => s.Id).ToList();
        if (sessionIds.Count > 0)
        {
            var tokens = await _context.RefreshTokenRecords
                .Where(r => sessionIds.Contains(r.SessionId) && r.RevokedAtUtc == null)
                .ToListAsync(cancellationToken);

            foreach (var token in tokens)
            {
                token.RevokedAtUtc = now;
                token.RevocationReason = reason;
            }
        }
    }

    public async Task RevokeTokenFamilyAsync(string tokenFamilyId, string reason, CancellationToken cancellationToken = default)
    {
        var now = DateTime.UtcNow;
        var sessions = await _context.UserSessions
            .Where(s => s.TokenFamilyId == tokenFamilyId && !s.IsRevoked)
            .ToListAsync(cancellationToken);

        foreach (var s in sessions)
        {
            s.IsRevoked = true;
            s.RevokedAtUtc = now;
            s.RevocationReason = reason;
            _memoryCache?.Set($"auth_revoked_sid:{s.Id}", true, TimeSpan.FromMinutes(2));
            await CacheRevokedSessionAsync(s.Id, reason);
        }

        var tokens = await _context.RefreshTokenRecords
            .Where(r => r.TokenFamilyId == tokenFamilyId && r.RevokedAtUtc == null)
            .ToListAsync(cancellationToken);

        foreach (var token in tokens)
        {
            token.RevokedAtUtc = now;
            token.RevocationReason = reason;
        }
    }

    private async Task CacheRevokedSessionAsync(string sessionId, string reason)
    {
        _memoryCache?.Set($"auth_revoked_sid:{sessionId}", true, TimeSpan.FromMinutes(2));
        if (_redis is { IsConnected: true })
        {
            try
            {
                var db = _redis.GetDatabase();
                await db.StringSetAsync($"revoked_sid:{sessionId}", reason, TimeSpan.FromDays(15));
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Redis CacheRevokedSessionAsync failed for {SessionId}", sessionId);
            }
        }
    }
}
