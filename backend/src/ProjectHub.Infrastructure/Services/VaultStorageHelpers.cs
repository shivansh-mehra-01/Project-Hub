using ProjectHub.Domain.Enums;

namespace ProjectHub.Infrastructure.Services;

internal static class VaultStorageHelpers
{
    public const long MaxFileSizeBytes = 25 * 1024 * 1024; // 25 MB (26,214,400 bytes)

    public static readonly HashSet<string> PermittedVaultExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".pdf",
        ".pptx",
        ".ppt"
    };

    public static readonly Dictionary<string, string> MimeTypeMap = new(StringComparer.OrdinalIgnoreCase)
    {
        { ".pdf", "application/pdf" },
        { ".pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation" },
        { ".ppt", "application/vnd.ms-powerpoint" },
        { ".docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
        { ".doc", "application/msword" },
        { ".zip", "application/zip" },
        { ".txt", "text/plain" },
        { ".csv", "text/csv" },
        { ".xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
        { ".xls", "application/vnd.ms-excel" },
        { ".png", "image/png" },
        { ".jpg", "image/jpeg" },
        { ".jpeg", "image/jpeg" },
        { ".webp", "image/webp" },
        { ".gif", "image/gif" },
        { ".svg", "image/svg+xml" },
        { ".mp4", "video/mp4" },
        { ".mov", "video/quicktime" }
    };

    private static readonly HashSet<string> BlockedExecutableExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".exe", ".bat", ".cmd", ".ps1", ".sh", ".msi", ".dll", ".vbs", ".com", ".scr", ".pif"
    };

    public static (string StoredFileName, string Extension, string ContentType) PrepareGeneralUpload(string originalFileName)
    {
        var sanitizedFileName = Path.GetFileName(originalFileName);
        if (string.IsNullOrWhiteSpace(sanitizedFileName))
        {
            sanitizedFileName = "upload.bin";
        }

        var ext = Path.GetExtension(sanitizedFileName).ToLowerInvariant();
        if (BlockedExecutableExtensions.Contains(ext))
        {
            throw new ArgumentException($"Executable file type '{ext}' is not permitted.");
        }

        var storedFileName = $"eval-{Guid.NewGuid():N}{ext}";
        var contentType = GetContentTypeFromExtension(ext);
        return (storedFileName, ext, contentType);
    }

    public static (string SanitizedSlot, string StoredFileName, string Extension, string ContentType) PrepareUpload(
        string slotType,
        string originalFileName)
    {
        var sanitizedFileName = Path.GetFileName(originalFileName);
        if (string.IsNullOrWhiteSpace(sanitizedFileName))
        {
            sanitizedFileName = $"{slotType}.pdf";
        }

        var ext = Path.GetExtension(sanitizedFileName).ToLowerInvariant();
        if (string.IsNullOrWhiteSpace(ext))
        {
            ext = ".pdf";
        }

        if (!PermittedVaultExtensions.Contains(ext))
        {
            throw new ArgumentException(
                $"Invalid deliverable extension '{ext}'. Only .pdf, .ppt, and .pptx files are permitted in the capstone document vault.");
        }

        if (!Enum.TryParse<ArtifactSlotType>(slotType, ignoreCase: true, out var parsedSlot) ||
            !Enum.IsDefined(parsedSlot))
        {
            throw new ArgumentException($"Invalid deliverable slot '{slotType}'.");
        }

        var sanitizedSlot = parsedSlot.ToString();
        var storedFileName = $"{sanitizedSlot}-{Guid.NewGuid():N}{ext}";
        var contentType = GetContentTypeFromExtension(ext);

        return (sanitizedSlot, storedFileName, ext, contentType);
    }

    public static string GetContentType(string fileNameOrKey)
    {
        var ext = Path.GetExtension(fileNameOrKey).ToLowerInvariant();
        return GetContentTypeFromExtension(ext);
    }

    public static string GetContentTypeFromExtension(string ext)
    {
        return MimeTypeMap.TryGetValue(ext, out var mime) ? mime : "application/octet-stream";
    }

    public static bool HasValidMagicBytes(string ext, byte[] header, int length)
    {
        return ext switch
        {
            // %PDF-
            ".pdf" => length >= 5 &&
                      header[0] == 0x25 && header[1] == 0x50 && header[2] == 0x44 && header[3] == 0x46 && header[4] == 0x2D,
            // ZIP (PK\x03\x04)
            ".pptx" => length >= 4 &&
                       header[0] == 0x50 && header[1] == 0x4B && header[2] == 0x03 && header[3] == 0x04,
            // OLE Compound Document (D0 CF 11 E0)
            ".ppt" => length >= 4 &&
                      header[0] == 0xD0 && header[1] == 0xCF && header[2] == 0x11 && header[3] == 0xE0,
            _ => false
        };
    }

    public static string NormalizeStorageKey(string storageKey)
    {
        if (string.IsNullOrWhiteSpace(storageKey))
        {
            throw new ArgumentException("Storage key cannot be empty.", nameof(storageKey));
        }

        var normalized = storageKey.Replace('\\', '/').TrimStart('/');
        if (normalized.Contains("..", StringComparison.Ordinal))
        {
            throw new UnauthorizedAccessException("Storage key contains invalid path traversal segments.");
        }

        return normalized;
    }
}
