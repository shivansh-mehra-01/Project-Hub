using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using ProjectHub.Application.Interfaces;
using ProjectHub.Infrastructure.Data;
using ProjectHub.Infrastructure.Interceptors;
using ProjectHub.Infrastructure.Persistence;
using ProjectHub.Infrastructure.Security;
using ProjectHub.Infrastructure.Services;

namespace ProjectHub.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddHttpContextAccessor();

        // Register Scoped Tenant and User Contexts
        services.AddScoped<ITenantContext, TenantContext>();
        services.AddScoped<ICurrentUser, CurrentUser>();
        services.AddScoped<IJwtTokenService, JwtTokenService>();
        services.AddScoped<ISessionSecurityService, SessionSecurityService>();

        var redisConn = configuration["Redis:ConnectionString"];
        if (!string.IsNullOrWhiteSpace(redisConn))
        {
            services.AddSingleton<StackExchange.Redis.IConnectionMultiplexer>(_ =>
            {
                var options = StackExchange.Redis.ConfigurationOptions.Parse(redisConn);
                options.AbortOnConnectFail = false;
                options.ConnectTimeout = 1000;
                options.SyncTimeout = 1000;
                return StackExchange.Redis.ConnectionMultiplexer.Connect(options);
            });
        }

        var emailProvider = configuration["Email:Provider"];
        if (string.Equals(emailProvider, "Smtp", StringComparison.OrdinalIgnoreCase))
        {
            services.AddScoped<IEmailSender, SmtpEmailSender>();
        }
        else
        {
            services.AddScoped<IEmailSender, LoggingEmailSender>();
        }

        services.AddSingleton<EmailOutboxMetrics>();
        services.AddScoped<IEmailOutboxService, EmailOutboxService>();
        services.AddHostedService<EmailOutboxWorker>();
        services.AddHttpClient<IPushNotificationService, ExpoPushNotificationService>(client =>
        {
            client.Timeout = TimeSpan.FromSeconds(10);
        });

        var vaultProvider = configuration["Vault:Provider"];
        if (!string.IsNullOrWhiteSpace(vaultProvider) &&
            (vaultProvider.Equals("S3", StringComparison.OrdinalIgnoreCase) ||
             vaultProvider.Equals("Supabase", StringComparison.OrdinalIgnoreCase) ||
             vaultProvider.Equals("SupabaseS3", StringComparison.OrdinalIgnoreCase) ||
             vaultProvider.Equals("R2", StringComparison.OrdinalIgnoreCase) ||
             vaultProvider.Equals("CloudflareR2", StringComparison.OrdinalIgnoreCase)))
        {
            services.AddSingleton<IFileStorageService, S3FileStorageService>();
        }
        else
        {
            services.AddScoped<IFileStorageService, LocalDiskStorageService>();
        }

        // Register EF Core Interceptors
        services.AddScoped<AuditSaveChangesInterceptor>();
        services.AddScoped<TenantRlsConnectionInterceptor>();

        // Connection string
        var connectionString = configuration.GetConnectionString("DefaultConnection")
                               ?? "Host=localhost;Port=5432;Database=projecthub_db;Username=postgres;Password=postgres;";

        // Register DbContext if not already configured (e.g. in integration test harness)
        if (!services.Any(d => d.ServiceType == typeof(DbContextOptions<ProjectHubDbContext>)))
        {
            services.AddDbContext<ProjectHubDbContext>((serviceProvider, options) =>
            {
                var auditInterceptor = serviceProvider.GetRequiredService<AuditSaveChangesInterceptor>();
                var rlsInterceptor = serviceProvider.GetRequiredService<TenantRlsConnectionInterceptor>();

                options.UseNpgsql(connectionString, npgsqlOptions =>
                {
                    npgsqlOptions.MigrationsAssembly(typeof(ProjectHubDbContext).Assembly.FullName);
                    npgsqlOptions.EnableRetryOnFailure(maxRetryCount: 3);
                })
                .AddInterceptors(auditInterceptor, rlsInterceptor)
                .ConfigureWarnings(w => w.Ignore(Microsoft.EntityFrameworkCore.Diagnostics.RelationalEventId.PendingModelChangesWarning));
            });

            // Alias registration for AppDbContext
            services.AddDbContext<AppDbContext>((serviceProvider, options) =>
            {
                var auditInterceptor = serviceProvider.GetRequiredService<AuditSaveChangesInterceptor>();
                var rlsInterceptor = serviceProvider.GetRequiredService<TenantRlsConnectionInterceptor>();

                options.UseNpgsql(connectionString, npgsqlOptions =>
                {
                    npgsqlOptions.MigrationsAssembly(typeof(ProjectHubDbContext).Assembly.FullName);
                    npgsqlOptions.EnableRetryOnFailure(maxRetryCount: 3);
                })
                .AddInterceptors(auditInterceptor, rlsInterceptor)
                .ConfigureWarnings(w => w.Ignore(Microsoft.EntityFrameworkCore.Diagnostics.RelationalEventId.PendingModelChangesWarning));
            });
        }

        services.AddScoped<IAppDbContext>(sp => sp.GetRequiredService<ProjectHubDbContext>());
        services.AddScoped<Services.Evaluation.EvaluationAuthorizationService>();
        services.AddScoped<Services.Evaluation.EvaluationPlanValidationService>();
        services.AddScoped<Services.Evaluation.EvaluationDependencyAndMarkingService>();

        return services;
    }
}
