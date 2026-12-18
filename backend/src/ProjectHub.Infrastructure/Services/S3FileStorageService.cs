using System.Net;
using System.Security.Cryptography;
using Amazon;
using Amazon.Runtime;
using Amazon.S3;
using Amazon.S3.Model;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using ProjectHub.Application.Interfaces;

namespace ProjectHub.Infrastructure.Services;

public class S3FileStorageService : IFileStorageService, IDisposable
{
    private readonly IAmazonS3 _s3Client;
    private readonly string _bucketName;
    private readonly ILogger<S3FileStorageService> _logger;

    public S3FileStorageService(IConfiguration configuration, ILogger<S3FileStorageService> logger)
    {
        _logger = logger;

        _bucketName = configuration["Vault:S3:BucketName"]
            ?? throw new InvalidOperationException("Configuration key 'Vault:S3:BucketName' is required when Vault:Provider is S3.");
        var accessKey = configuration["Vault:S3:AccessKey"]
            ?? throw new InvalidOperationException("Configuration key 'Vault:S3:AccessKey' is required when Vault:Provider is S3.");
        var secretKey = configuration["Vault:S3:SecretKey"]
            ?? throw new InvalidOperationException("Configuration key 'Vault:S3:SecretKey' is required when Vault:Provider is S3.");

        var serviceUrl = configuration["Vault:S3:ServiceUrl"];
        var region = configuration["Vault:S3:Region"];
        var forcePathStyle = !bool.TryParse(configuration["Vault:S3:ForcePathStyle"], out var parsedPathStyle) || parsedPathStyle;

        var s3Config = new AmazonS3Config
        {
            ForcePathStyle = forcePathStyle
        };

        if (!string.IsNullOrWhiteSpace(serviceUrl))
        {
            s3Config.ServiceURL = serviceUrl.TrimEnd('/');
            s3Config.AuthenticationRegion = string.IsNullOrWhiteSpace(region) ? "us-east-1" : region;
        }
        else if (!string.IsNullOrWhiteSpace(region))
        {
            s3Config.RegionEndpoint = RegionEndpoint.GetBySystemName(region);
        }

        var credentials = new BasicAWSCredentials(accessKey, secretKey);
        _s3Client = new AmazonS3Client(credentials, s3Config);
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

        var (sanitizedSlot, storedFileName, ext, contentType) =
            VaultStorageHelpers.PrepareUpload(slotType, originalFileName);

        using var sha256 = SHA256.Create();
        await using var bufferStream = new MemoryStream();
        var buffer = new byte[81920];
        var headerBytes = new byte[8];
        int headerRead = 0;
        long totalBytes = 0;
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
                    throw new ArgumentException($"File content does not match the declared '{ext}' format.");
                }
            }

            totalBytes += bytesRead;
            if (totalBytes > VaultStorageHelpers.MaxFileSizeBytes)
            {
                throw new InvalidOperationException(
                    $"File exceeds maximum allowed upload size of 25 MB (attempted: {totalBytes / (1024 * 1024)} MB).");
            }

            sha256.TransformBlock(buffer, 0, bytesRead, null, 0);
            await bufferStream.WriteAsync(buffer.AsMemory(0, bytesRead), cancellationToken);
        }

        if (totalBytes == 0 || !VaultStorageHelpers.HasValidMagicBytes(ext, headerBytes, headerRead))
        {
            throw new ArgumentException($"File content does not match the declared '{ext}' format.");
        }

        sha256.TransformFinalBlock(Array.Empty<byte>(), 0, 0);
        var checksumHex = Convert.ToHexString(sha256.Hash ?? Array.Empty<byte>()).ToLowerInvariant();
        var storageKey = $"vault/{collegeId:D}/{teamId:D}/{sanitizedSlot}/{storedFileName}";

        bufferStream.Position = 0;

        var putRequest = new PutObjectRequest
        {
            BucketName = _bucketName,
            Key = storageKey,
            InputStream = bufferStream,
            ContentType = contentType,
            AutoCloseStream = false,
            UseChunkEncoding = false
        };
        putRequest.Metadata.Add("sha256", checksumHex);

        await _s3Client.PutObjectAsync(putRequest, cancellationToken);

        _logger.LogInformation(
            "Stored vault artifact {FileName} ({Bytes} bytes, SHA-256: {Checksum}) in S3 bucket {Bucket} under key {StorageKey}",
            storedFileName, totalBytes, checksumHex, _bucketName, storageKey);

        return (storageKey, checksumHex, totalBytes);
    }

    public async Task<(Stream FileStream, string ContentType)> OpenReadAsync(
        string storageKey,
        CancellationToken cancellationToken = default)
    {
        var normalizedKey = VaultStorageHelpers.NormalizeStorageKey(storageKey);

        try
        {
            var response = await _s3Client.GetObjectAsync(_bucketName, normalizedKey, cancellationToken);
            var contentType = !string.IsNullOrWhiteSpace(response.Headers.ContentType)
                ? response.Headers.ContentType
                : VaultStorageHelpers.GetContentType(normalizedKey);

            return (new S3ObjectResponseStream(response), contentType);
        }
        catch (AmazonS3Exception ex) when (ex.StatusCode == HttpStatusCode.NotFound)
        {
            _logger.LogWarning("Vault deliverable not found in S3 bucket {Bucket} for key {StorageKey}.", _bucketName, normalizedKey);
            throw new FileNotFoundException($"Stored artifact file not found for key '{storageKey}'.", normalizedKey, ex);
        }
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

        return new StoredFileResult
        {
            StorageKey = storageKey,
            FileName = Path.GetFileName(fileName),
            Sha256Checksum = checksum,
            FileSizeBytes = fileSizeBytes,
            ContentType = VaultStorageHelpers.GetContentType(fileName)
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

        using var sha256 = SHA256.Create();
        await using var bufferStream = new MemoryStream();
        var buffer = new byte[81920];
        long totalBytes = 0;
        int bytesRead;

        while ((bytesRead = await fileStream.ReadAsync(buffer, cancellationToken)) > 0)
        {
            totalBytes += bytesRead;
            if (totalBytes > VaultStorageHelpers.MaxFileSizeBytes)
                throw new InvalidOperationException("File exceeds maximum allowed upload size of 25 MB.");
            sha256.TransformBlock(buffer, 0, bytesRead, null, 0);
            await bufferStream.WriteAsync(buffer.AsMemory(0, bytesRead), cancellationToken);
        }

        if (totalBytes == 0)
            throw new ArgumentException("Uploaded file cannot be empty.");

        sha256.TransformFinalBlock(Array.Empty<byte>(), 0, 0);
        var checksumHex = Convert.ToHexString(sha256.Hash ?? Array.Empty<byte>()).ToLowerInvariant();
        var storageKey = $"vault/{collegeId:D}/{teamId:D}/Evaluation/{storedFileName}";

        bufferStream.Position = 0;
        var putRequest = new PutObjectRequest
        {
            BucketName = _bucketName,
            Key = storageKey,
            InputStream = bufferStream,
            ContentType = contentType,
            AutoCloseStream = false,
            UseChunkEncoding = false
        };
        putRequest.Metadata.Add("sha256", checksumHex);
        await _s3Client.PutObjectAsync(putRequest, cancellationToken);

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
        var normalizedKey = VaultStorageHelpers.NormalizeStorageKey(storageKey);
        var fileName = Path.GetFileName(normalizedKey);
        var (stream, contentType) = await OpenReadAsync(normalizedKey, cancellationToken);
        return (stream, contentType, fileName);
    }

    public async Task<bool> FileExistsAsync(string storageKey, CancellationToken cancellationToken = default)
    {
        var normalizedKey = VaultStorageHelpers.NormalizeStorageKey(storageKey);
        try
        {
            await _s3Client.GetObjectMetadataAsync(_bucketName, normalizedKey, cancellationToken);
            return true;
        }
        catch (AmazonS3Exception ex) when (ex.StatusCode == HttpStatusCode.NotFound)
        {
            return false;
        }
    }

    public async Task DeleteFileAsync(string storageKey, CancellationToken cancellationToken = default)
    {
        var normalizedKey = VaultStorageHelpers.NormalizeStorageKey(storageKey);
        await _s3Client.DeleteObjectAsync(_bucketName, normalizedKey, cancellationToken);
        _logger.LogInformation("Deleted vault file from S3 bucket {Bucket}: {StorageKey}", _bucketName, normalizedKey);
    }

    public string GetPhysicalPath(string storageKey)
    {
        var normalizedKey = VaultStorageHelpers.NormalizeStorageKey(storageKey);
        return $"s3://{_bucketName}/{normalizedKey}";
    }

    public void Dispose()
    {
        _s3Client.Dispose();
        GC.SuppressFinalize(this);
    }

    private sealed class S3ObjectResponseStream : Stream
    {
        private readonly GetObjectResponse _response;
        private readonly Stream _inner;

        public S3ObjectResponseStream(GetObjectResponse response)
        {
            _response = response;
            _inner = response.ResponseStream;
        }

        public override bool CanRead => _inner.CanRead;
        public override bool CanSeek => _inner.CanSeek;
        public override bool CanWrite => false;
        public override long Length => _inner.Length;
        public override long Position { get => _inner.Position; set => _inner.Position = value; }
        public override void Flush() => _inner.Flush();
        public override int Read(byte[] buffer, int offset, int count) => _inner.Read(buffer, offset, count);
        public override Task<int> ReadAsync(byte[] buffer, int offset, int count, CancellationToken cancellationToken)
            => _inner.ReadAsync(buffer, offset, count, cancellationToken);
        public override ValueTask<int> ReadAsync(Memory<byte> buffer, CancellationToken cancellationToken = default)
            => _inner.ReadAsync(buffer, cancellationToken);
        public override long Seek(long offset, SeekOrigin origin) => _inner.Seek(offset, origin);
        public override void SetLength(long value) => throw new NotSupportedException();
        public override void Write(byte[] buffer, int offset, int count) => throw new NotSupportedException();

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                _inner.Dispose();
                _response.Dispose();
            }
            base.Dispose(disposing);
        }

        public override async ValueTask DisposeAsync()
        {
            await _inner.DisposeAsync();
            _response.Dispose();
            await base.DisposeAsync();
        }
    }
}
