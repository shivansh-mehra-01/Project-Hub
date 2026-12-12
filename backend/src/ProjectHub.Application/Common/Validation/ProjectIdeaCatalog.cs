using System.Text.RegularExpressions;

namespace ProjectHub.Application.Common.Validation;

public sealed record SdgDefinition(int Number, string Code, string Name)
{
    public string DisplayLabel => $"SDG {Number} — {Name}";
}

public static partial class ProjectIdeaCatalog
{
    public static readonly IReadOnlyList<string> PredefinedDomains = new[]
    {
        "AI & ML",
        "Data Science & Analytics",
        "Web Development",
        "Mobile Application Development",
        "IoT",
        "Cybersecurity",
        "Cloud Computing & DevOps",
        "Computer Vision",
        "Robotics & Automation",
        "Blockchain",
        "Embedded Systems",
        "Software Engineering",
        "Healthcare Technology",
        "Smart Agriculture",
        "Renewable Energy & Sustainability",
        "Smart City & Infrastructure",
        "Education Technology",
        "Finance & FinTech",
        "Networking & Communication",
        "Other / Interdisciplinary"
    };

    private static readonly Dictionary<string, string> DomainLookup =
        PredefinedDomains.ToDictionary(d => d, d => d, StringComparer.OrdinalIgnoreCase);

    public static readonly IReadOnlyList<SdgDefinition> OfficialSdgs = new SdgDefinition[]
    {
        new(1, "SDG-1", "No Poverty"),
        new(2, "SDG-2", "Zero Hunger"),
        new(3, "SDG-3", "Good Health and Well-being"),
        new(4, "SDG-4", "Quality Education"),
        new(5, "SDG-5", "Gender Equality"),
        new(6, "SDG-6", "Clean Water and Sanitation"),
        new(7, "SDG-7", "Affordable and Clean Energy"),
        new(8, "SDG-8", "Decent Work and Economic Growth"),
        new(9, "SDG-9", "Industry, Innovation and Infrastructure"),
        new(10, "SDG-10", "Reduced Inequalities"),
        new(11, "SDG-11", "Sustainable Cities and Communities"),
        new(12, "SDG-12", "Responsible Consumption and Production"),
        new(13, "SDG-13", "Climate Action"),
        new(14, "SDG-14", "Life Below Water"),
        new(15, "SDG-15", "Life on Land"),
        new(16, "SDG-16", "Peace, Justice and Strong Institutions"),
        new(17, "SDG-17", "Partnerships for the Goals")
    };

    private static readonly Dictionary<int, SdgDefinition> SdgByNumber =
        OfficialSdgs.ToDictionary(s => s.Number);

    [GeneratedRegex(@"^(?:sdg[\s\-_]*)?(\d{1,2})(?:\s*[—\-:].*)?$", RegexOptions.IgnoreCase)]
    private static partial Regex SdgTokenRegex();

    public static string? NormalizeDomain(string? input)
    {
        if (string.IsNullOrWhiteSpace(input)) return null;
        return DomainLookup.TryGetValue(input.Trim(), out var canonical) ? canonical : null;
    }

    public static string? NormalizeSdgCode(string? input)
    {
        if (string.IsNullOrWhiteSpace(input)) return null;
        var match = SdgTokenRegex().Match(input.Trim());
        if (!match.Success || !int.TryParse(match.Groups[1].Value, out var num))
        {
            return null;
        }
        return SdgByNumber.TryGetValue(num, out var def) ? def.Code : null;
    }

    public static (string PrimarySdgCode, List<string> SecondarySdgCodes, List<string> Errors) ValidateSdgSelection(
        string? primarySdgCode,
        IEnumerable<string>? secondarySdgCodes)
    {
        var errors = new List<string>();
        var ordered = new List<string>();

        if (!string.IsNullOrWhiteSpace(primarySdgCode))
        {
            var normalized = NormalizeSdgCode(primarySdgCode);
            if (normalized == null)
            {
                errors.Add($"Invalid primary SDG '{primarySdgCode}'. Use SDG 1 through SDG 17.");
            }
            else
            {
                ordered.Add(normalized);
            }
        }

        if (secondarySdgCodes != null)
        {
            foreach (var raw in secondarySdgCodes)
            {
                if (string.IsNullOrWhiteSpace(raw)) continue;
                var normalized = NormalizeSdgCode(raw);
                if (normalized == null)
                {
                    errors.Add($"Invalid secondary SDG '{raw}'. Use SDG 1 through SDG 17.");
                    continue;
                }
                if (ordered.Contains(normalized, StringComparer.OrdinalIgnoreCase))
                {
                    errors.Add($"Duplicate SDG selection '{normalized}' is not allowed.");
                    continue;
                }
                ordered.Add(normalized);
            }
        }

        if (ordered.Count > 3)
        {
            errors.Add("You can select at most 1 primary SDG and 2 secondary SDGs (3 total).");
        }

        if (errors.Count > 0 || ordered.Count == 0)
        {
            return (string.Empty, new List<string>(), errors);
        }

        return (ordered[0], ordered.Skip(1).Take(2).ToList(), errors);
    }

    public static (string PrimarySdgCode, List<string> SecondarySdgCodes, List<string> Errors) ParseBulkSdgCell(string? cellValue)
    {
        if (string.IsNullOrWhiteSpace(cellValue))
        {
            return (string.Empty, new List<string>(), new List<string>());
        }

        var tokens = cellValue
            .Split(new[] { ',', ';', '|' }, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

        if (tokens.Length == 0)
        {
            return (string.Empty, new List<string>(), new List<string>());
        }

        return ValidateSdgSelection(tokens[0], tokens.Skip(1));
    }

    public static List<string> ParseSdgCsv(string? csv) =>
        string.IsNullOrWhiteSpace(csv)
            ? new List<string>()
            : csv.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToList();
}
