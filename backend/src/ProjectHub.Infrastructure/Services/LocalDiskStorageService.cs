using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using ProjectHub.Application.Interfaces;
using ProjectHub.Domain.Enums;

namespace ProjectHub.Infrastructure.Services;

public class LocalDiskStorageService : IFileStorageService
{
    private readonly string _baseStoragePath;
    private readonly ILogger<LocalDiskStorageService> _logger;
    private readonly IConfiguration _configuration;

    public LocalDiskStorageService(IConfiguration configuration, ILogger<LocalDiskStorageService> logger)
    {
        _logger = logger;
        _configuration = configuration;

        // Cloud Provider Hook:
        // When configuration key "Vault:Provider" is set to "S3" or "CloudflareR2",
        // the application can instantiate an AmazonS3Client or AWSS3CompatibleClient
        // with credentials from "Vault:S3:AccessKey", "Vault:S3:SecretKey", "Vault:S3:ServiceUrl".
        var configuredPath = configuration["Vault:StoragePath"];
        _baseStoragePath = !string.IsNullOrWhiteSpace(configuredPath)
            ? Path.GetFullPath(configuredPath)
            : Path.Combine(Directory.GetCurrentDirectory(), "App_Data", "vault");

        if (!Directory.Exists(_baseStoragePath))
        {
            Directory.CreateDirectory(_baseStoragePath);
        }
    }

    public async Task<(string StorageKey, string Sha256Checksum, long FileSizeBytes)> SaveAsync(
        Guid collegeId,
        Guid teamId,
        string slotType,
        string originalFileName,
        Stream content,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(content);

        var (sanitizedSlot, storedFileName, ext, _) =
            VaultStorageHelpers.PrepareUpload(slotType, originalFileName);
        var relativeDir = Path.Combine(collegeId.ToString("D"), teamId.ToString("D"), sanitizedSlot);
        var baseFullPath = Path.GetFullPath(_baseStoragePath);
        var baseWithSep = baseFullPath.EndsWith(Path.DirectorySeparatorChar)
            ? baseFullPath
            : baseFullPath + Path.DirectorySeparatorChar;
        var targetDir = Path.GetFullPath(Path.Combine(baseFullPath, relativeDir));
        if (!targetDir.StartsWith(baseWithSep, StringComparison.OrdinalIgnoreCase))
        {
            throw new UnauthorizedAccessException("Invalid storage directory path.");
        }

        if (!Directory.Exists(targetDir))
        {
            Directory.CreateDirectory(targetDir);
        }

        var targetFilePath = Path.GetFullPath(Path.Combine(targetDir, storedFileName));
        if (!targetFilePath.StartsWith(baseWithSep, StringComparison.OrdinalIgnoreCase))
        {
            throw new UnauthorizedAccessException("Invalid storage file path.");
        }

        using var sha256 = SHA256.Create();
        long totalBytes = 0;
        var headerBytes = new byte[8];
        int headerRead = 0;

        await using (var outputStream = new FileStream(targetFilePath, FileMode.CreateNew, FileAccess.Write, FileShare.None, 81920, true))
        {
            var buffer = new byte[81920];
            int bytesRead;

            while ((bytesRead = await content.ReadAsync(buffer.AsMemory(0, buffer.Length), cancellationToken)) > 0)
            {
                if (headerRead < headerBytes.Length)
                {
                    var toCopy = Math.Min(bytesRead, headerBytes.Length - headerRead);
                    Array.Copy(buffer, 0, headerBytes, headerRead, toCopy);
                    headerRead += toCopy;

                    if (headerRead >= 4 && !VaultStorageHelpers.HasValidMagicBytes(ext, headerBytes, headerRead))
                    {
                        outputStream.Close();
                        File.Delete(targetFilePath);
                        throw new ArgumentException($"File content does not match the declared '{ext}' format.");
                    }
                }

                totalBytes += bytesRead;
                if (totalBytes > VaultStorageHelpers.MaxFileSizeBytes)
                {
                    outputStream.Close();
                    File.Delete(targetFilePath);
                    throw new InvalidOperationException($"File exceeds maximum allowed upload size of 25 MB (attempted: {totalBytes / (1024 * 1024)} MB).");
                }

                sha256.TransformBlock(buffer, 0, bytesRead, null, 0);
                await outputStream.WriteAsync(buffer.AsMemory(0, bytesRead), cancellationToken);
            }

            if (totalBytes == 0 || !VaultStorageHelpers.HasValidMagicBytes(ext, headerBytes, headerRead))
            {
                outputStream.Close();
                File.Delete(targetFilePath);
                throw new ArgumentException($"File content does not match the declared '{ext}' format.");
            }

            sha256.TransformFinalBlock(Array.Empty<byte>(), 0, 0);
        }

        var hashBytes = sha256.Hash ?? Array.Empty<byte>();
        var checksumHex = Convert.ToHexString(hashBytes).ToLowerInvariant();
        var storageKey = $"vault/{relativeDir.Replace('\\', '/')}/{storedFileName}";

        _logger.LogInformation(
            "Stored vault artifact {FileName} ({Bytes} bytes, SHA-256: {Checksum}) under key {StorageKey}",
            storedFileName, totalBytes, checksumHex, storageKey);

        return (storageKey, checksumHex, totalBytes);
    }

    public async Task<(Stream FileStream, string ContentType)> OpenReadAsync(
        string storageKey,
        CancellationToken cancellationToken = default)
    {
        var physicalPath = GetPhysicalPath(storageKey);
        var fileName = Path.GetFileName(physicalPath);
        var contentType = VaultStorageHelpers.GetContentType(fileName);

        if (File.Exists(physicalPath))
        {
            var fileStream = new FileStream(physicalPath, FileMode.Open, FileAccess.Read, FileShare.Read, 81920, true);
            return await Task.FromResult<(Stream, string)>((fileStream, contentType));
        }

        _logger.LogWarning("Vault deliverable not found on disk at {PhysicalPath} for key {StorageKey}.", physicalPath, storageKey);
        throw new FileNotFoundException($"Stored artifact file not found for key '{storageKey}'.", physicalPath);
    }

    public async Task<StoredFileResult> SaveFileAsync(
        Guid collegeId,
        Guid teamId,
        string slot,
        string fileName,
        Stream fileStream,
        CancellationToken cancellationToken = default)
    {
        var (storageKey, checksum, fileSizeBytes) = await SaveAsync(
            collegeId,
            teamId,
            slot,
            fileName,
            fileStream,
            cancellationToken);

        var contentType = VaultStorageHelpers.GetContentType(fileName);

        return new StoredFileResult
        {
            StorageKey = storageKey,
            FileName = Path.GetFileName(fileName),
            Sha256Checksum = checksum,
            FileSizeBytes = fileSizeBytes,
            ContentType = contentType
        };
    }

    public async Task<StoredFileResult> SaveEvaluationFileAsync(
        Guid collegeId,
        Guid teamId,
        string fileName,
        Stream fileStream,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(fileStream);
        var (storedFileName, _, contentType) = VaultStorageHelpers.PrepareGeneralUpload(fileName);
        var relativeDir = Path.Combine(collegeId.ToString("D"), teamId.ToString("D"), "Evaluation");
        var baseFullPath = Path.GetFullPath(_baseStoragePath);
        var targetDir = Path.GetFullPath(Path.Combine(baseFullPath, relativeDir));
        if (!Directory.Exists(targetDir)) Directory.CreateDirectory(targetDir);

        var targetFilePath = Path.GetFullPath(Path.Combine(targetDir, storedFileName));
        using var sha256 = SHA256.Create();
        long totalBytes = 0;

        await using (var outputStream = new FileStream(targetFilePath, FileMode.CreateNew, FileAccess.Write, FileShare.None, 81920, true))
        {
            var buffer = new byte[81920];
            int bytesRead;
            while ((bytesRead = await fileStream.ReadAsync(buffer, cancellationToken)) > 0)
            {
                totalBytes += bytesRead;
                if (totalBytes > VaultStorageHelpers.MaxFileSizeBytes)
                {
                    outputStream.Close();
                    File.Delete(targetFilePath);
                    throw new InvalidOperationException("File exceeds maximum allowed upload size of 25 MB.");
                }
                sha256.TransformBlock(buffer, 0, bytesRead, null, 0);
                await outputStream.WriteAsync(buffer.AsMemory(0, bytesRead), cancellationToken);
            }
            if (totalBytes == 0)
            {
                outputStream.Close();
                File.Delete(targetFilePath);
                throw new ArgumentException("Uploaded file cannot be empty.");
            }
            sha256.TransformFinalBlock(Array.Empty<byte>(), 0, 0);
        }

        var checksumHex = Convert.ToHexString(sha256.Hash ?? Array.Empty<byte>()).ToLowerInvariant();
        var storageKey = $"vault/{relativeDir.Replace('\\', '/')}/{storedFileName}";

        return new StoredFileResult
        {
            StorageKey = storageKey,
            FileName = Path.GetFileName(fileName),
            Sha256Checksum = checksumHex,
            FileSizeBytes = totalBytes,
            ContentType = contentType
        };
    }

    public async Task<(Stream Stream, string ContentType, string FileName)> GetFileAsync(
        string storageKey,
        CancellationToken cancellationToken = default)
    {
        var physicalPath = GetPhysicalPath(storageKey);
        var fileName = Path.GetFileName(physicalPath);
        var (stream, contentType) = await OpenReadAsync(storageKey, cancellationToken);
        return (stream, contentType, fileName);
    }

    public Task<bool> FileExistsAsync(string storageKey, CancellationToken cancellationToken = default)
    {
        var physicalPath = GetPhysicalPath(storageKey);
        return Task.FromResult(File.Exists(physicalPath));
    }

    public Task DeleteFileAsync(string storageKey, CancellationToken cancellationToken = default)
    {
        var physicalPath = GetPhysicalPath(storageKey);
        if (File.Exists(physicalPath))
        {
            File.Delete(physicalPath);
            _logger.LogInformation("Deleted vault file from disk: {PhysicalPath}", physicalPath);
        }
        return Task.CompletedTask;
    }

    public string GetPhysicalPath(string storageKey)
    {
        var sanitizedKey = storageKey.TrimStart('/');
        if (sanitizedKey.StartsWith("vault/", StringComparison.OrdinalIgnoreCase))
        {
            sanitizedKey = sanitizedKey[6..];
        }

        sanitizedKey = sanitizedKey.Replace('/', Path.DirectorySeparatorChar).Replace('\\', Path.DirectorySeparatorChar);
        var baseFullPath = Path.GetFullPath(_baseStoragePath);
        var baseWithSep = baseFullPath.EndsWith(Path.DirectorySeparatorChar)
            ? baseFullPath
            : baseFullPath + Path.DirectorySeparatorChar;
        var resolvedPath = Path.GetFullPath(Path.Combine(baseFullPath, sanitizedKey));

        if (!resolvedPath.StartsWith(baseWithSep, StringComparison.OrdinalIgnoreCase))
        {
            throw new UnauthorizedAccessException("Storage key resolves outside the configured vault directory.");
        }

        return resolvedPath;
    }
}
