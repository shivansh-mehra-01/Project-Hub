using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace ProjectHub.Api.Services;

public sealed record EvalRecordStudent(string FullName, string RollNo);

public sealed record EvalRecordItemRow(
    int SerialNo,
    string ParameterTitle,
    decimal MaxMarks,
    IReadOnlyList<string> StudentCells);

public sealed record EvalRecordChecklistRow(string Label, bool IsChecked);

public sealed record EvalRecordStagePage(
    string Title,
    string DateText,
    decimal StageMaxMarks,
    IReadOnlyList<EvalRecordItemRow> Items,
    IReadOnlyList<string> StudentTotals,
    IReadOnlyList<EvalRecordChecklistRow> Checklist,
    string? Remarks);

public sealed record EvalRecordConsolidatedRow(
    int SerialNo,
    string StageTitle,
    decimal MaxMarks,
    IReadOnlyList<string> StudentCells);

public sealed record EvalRecordPdfModel(
    string CollegeName,
    string DepartmentCode,
    string AcademicSession,
    string Semester,
    string GroupNo,
    string ProjectTitle,
    string ConsolidatedDateText,
    string GuideName,
    string CoordinatorName,
    string HodName,
    decimal TotalMaxMarks,
    IReadOnlyList<EvalRecordStudent> Students,
    IReadOnlyList<EvalRecordStagePage> StagePages,
    IReadOnlyList<EvalRecordConsolidatedRow> ConsolidatedRows,
    IReadOnlyList<string> GrandTotals);

/// <summary>
/// Generates a print-ready A4 Project Evaluation Record PDF matching standard university/department format:
/// one sheet per evaluation stage followed by a consolidated grand-total record sheet.
/// </summary>
public static class EvalRecordPdfGenerator
{
    static EvalRecordPdfGenerator()
    {
        QuestPDF.Settings.License = LicenseType.Community;
    }

    private const float BorderWidth = 0.75f;
    private const string BorderColor = "#000000";

    public static byte[] Generate(EvalRecordPdfModel model)
    {
        var students = model.Students;
        // Minimum 4 columns visually so table always feels balanced like the printed college form
        var displaySlots = Math.Max(students.Count, 1);

        var doc = Document.Create(container =>
        {
            // Pages 1..N: Individual Stage Evaluation Sheets
            foreach (var stage in model.StagePages)
            {
                container.Page(page =>
                {
                    ConfigurePage(page);

                    page.Content().Column(col =>
                    {
                        var heading = stage.Title.Trim();
                        if (!heading.Contains("EVALUATION", StringComparison.OrdinalIgnoreCase))
                            heading = $"{heading} EVALUATION";

                        col.Item().AlignCenter().PaddingBottom(14)
                            .Text(heading.ToUpperInvariant())
                            .Bold().FontSize(12.5f).FontColor(Colors.Black);

                        col.Item().Element(c => RenderHeaderBlock(c, model, stage.DateText));

                        col.Item().PaddingTop(14).Element(c =>
                            RenderScoreTable(
                                c,
                                students,
                                displaySlots,
                                stage.Items.Select(it => (it.SerialNo, it.ParameterTitle, it.MaxMarks, it.StudentCells)).ToList(),
                                "TOTAL",
                                stage.StageMaxMarks,
                                stage.StudentTotals));

                        // Submission / Document Checklist (auto-checked from real submission status)
                        if (stage.Checklist.Count > 0)
                        {
                            col.Item().PaddingTop(14).Column(cl =>
                            {
                                cl.Item().PaddingBottom(6)
                                    .Text("Assessment / Submission Checklist:")
                                    .Bold().FontSize(9.5f);

                                cl.Item().Table(grid =>
                                {
                                    grid.ColumnsDefinition(cols =>
                                    {
                                        cols.RelativeColumn();
                                        cols.RelativeColumn();
                                    });

                                    foreach (var item in stage.Checklist)
                                    {
                                        grid.Cell().PaddingVertical(3).PaddingRight(8).Row(r =>
                                        {
                                            r.AutoItem().PaddingTop(1.5f).Element(box => DrawCheckbox(box, item.IsChecked));
                                            r.RelativeItem().PaddingLeft(6).Text(item.Label).FontSize(9);
                                        });
                                    }
                                });
                            });
                        }

                        // Remarks / Suggestions
                        col.Item().PaddingTop(18).Column(rm =>
                        {
                            rm.Item().Text("Remarks / Suggestions / Improvements Required:")
                                .Bold().FontSize(9.5f);

                            if (!string.IsNullOrWhiteSpace(stage.Remarks))
                            {
                                rm.Item().PaddingTop(4)
                                    .BorderBottom(BorderWidth).BorderColor(BorderColor)
                                    .PaddingBottom(3)
                                    .Text(stage.Remarks.Trim()).FontSize(9.5f);
                            }
                            else
                            {
                                rm.Item().PaddingTop(18)
                                    .BorderBottom(BorderWidth).BorderColor(BorderColor);
                            }
                        });
                    });

                    page.Footer().Element(c => RenderSignaturesFooter(c, model));
                });
            }

            // Final Page: Consolidated Project Evaluation Record
            container.Page(page =>
            {
                ConfigurePage(page);

                page.Content().Column(col =>
                {
                    col.Item().AlignCenter().PaddingBottom(14)
                        .Text("CONSOLIDATED PROJECT EVALUATION RECORD")
                        .Bold().FontSize(12.5f).FontColor(Colors.Black);

                    col.Item().Element(c => RenderHeaderBlock(c, model, model.ConsolidatedDateText));

                    col.Item().PaddingTop(16).Element(c =>
                        RenderScoreTable(
                            c,
                            students,
                            displaySlots,
                            model.ConsolidatedRows.Select(r => (r.SerialNo, r.StageTitle, r.MaxMarks, r.StudentCells)).ToList(),
                            "GRAND TOTAL",
                            model.TotalMaxMarks,
                            model.GrandTotals));
                });

                page.Footer().Element(c => RenderSignaturesFooter(c, model));
            });
        });

        return doc.GeneratePdf();
    }

    private static void ConfigurePage(PageDescriptor page)
    {
        page.Size(PageSizes.A4);
        page.MarginHorizontal(34);
        page.MarginTop(36);
        page.MarginBottom(32);
        page.PageColor(Colors.White);
        page.DefaultTextStyle(x => x.FontFamily("Lato").FontSize(10).FontColor(Colors.Black));
    }

    private static void RenderHeaderBlock(IContainer container, EvalRecordPdfModel model, string dateText)
    {
        container.Column(col =>
        {
            col.Spacing(6);

            col.Item().Row(row =>
            {
                row.RelativeItem(1.1f).Row(r =>
                {
                    r.AutoItem().Text("Academic Session: ").FontSize(10);
                    r.RelativeItem().BorderBottom(0.6f).BorderColor(BorderColor).PaddingLeft(3)
                        .Text(model.AcademicSession).SemiBold().FontSize(9.5f);
                });
                row.ConstantItem(12);
                row.RelativeItem(0.8f).Row(r =>
                {
                    r.AutoItem().Text("Semester: ").FontSize(10);
                    r.RelativeItem().BorderBottom(0.6f).BorderColor(BorderColor).PaddingLeft(3)
                        .Text(model.Semester).SemiBold().FontSize(9.5f);
                });
                row.ConstantItem(12);
                row.RelativeItem(1.1f).Row(r =>
                {
                    r.AutoItem().Text("Project Group No.: ").FontSize(10);
                    r.RelativeItem().BorderBottom(0.6f).BorderColor(BorderColor).PaddingLeft(3)
                        .Text(model.GroupNo).SemiBold().FontSize(9.5f);
                });
            });

            col.Item().Row(r =>
            {
                r.AutoItem().Text("Project Title: ").FontSize(10);
                r.RelativeItem().BorderBottom(0.6f).BorderColor(BorderColor).PaddingLeft(3)
                    .Text(model.ProjectTitle).SemiBold().FontSize(9.5f);
            });

            col.Item().Row(r =>
            {
                r.ConstantItem(200).Row(d =>
                {
                    d.AutoItem().Text("Date: ").FontSize(10);
                    d.RelativeItem().BorderBottom(0.6f).BorderColor(BorderColor).PaddingLeft(3)
                        .Text(dateText).FontSize(9.5f);
                });
            });
        });
    }

    private static void RenderScoreTable(
        IContainer container,
        IReadOnlyList<EvalRecordStudent> students,
        int displaySlots,
        IReadOnlyList<(int SerialNo, string Title, decimal MaxMarks, IReadOnlyList<string> StudentCells)> rows,
        string totalLabel,
        decimal totalMaxMarks,
        IReadOnlyList<string> studentTotals)
    {
        container.Table(table =>
        {
            table.ColumnsDefinition(cols =>
            {
                cols.ConstantColumn(30);           // S. No.
                cols.RelativeColumn(2.4f);         // Evaluation Parameter
                cols.ConstantColumn(44);           // Max. Marks
                for (var i = 0; i < displaySlots; i++)
                    cols.RelativeColumn(1.15f);    // Student Columns
            });

            // Header Row
            table.Header(header =>
            {
                header.Cell().Element(HeaderCell).Text("S.\nNo.").Bold().FontSize(8.5f);
                header.Cell().Element(HeaderCell).Text("Evaluation Parameter").Bold().FontSize(8.5f);
                header.Cell().Element(HeaderCell).Text("Max.\nMarks").Bold().FontSize(8.5f);

                for (var i = 0; i < displaySlots; i++)
                {
                    if (i < students.Count)
                    {
                        var st = students[i];
                        header.Cell().Element(StudentHeaderCell).Column(sc =>
                        {
                            sc.Item().AlignCenter().Text(st.FullName.ToUpperInvariant()).Bold().FontSize(7.5f);
                            if (!string.IsNullOrWhiteSpace(st.RollNo))
                                sc.Item().PaddingTop(1).AlignCenter().Text(st.RollNo.ToUpperInvariant()).FontSize(6.8f);
                        });
                    }
                    else
                    {
                        header.Cell().Element(StudentHeaderCell).Text("STUDENT NAME\n& ROLL NO.").Bold().FontSize(6.8f);
                    }
                }
            });

            // Data Rows
            foreach (var row in rows)
            {
                table.Cell().Element(BodyCenterCell).Text(row.SerialNo.ToString()).FontSize(9);
                table.Cell().Element(BodyLeftCell).Text(row.Title).FontSize(9.2f);
                table.Cell().Element(BodyCenterCell).Text(FormatNum(row.MaxMarks)).FontSize(9);

                for (var i = 0; i < displaySlots; i++)
                {
                    var val = i < row.StudentCells.Count ? row.StudentCells[i] : "";
                    table.Cell().Element(BodyCenterCell).Text(val).FontSize(9);
                }
            }

            // Total / Grand Total Row
            table.Cell().Element(BodyCenterCell).Text("");
            table.Cell().Element(BodyLeftCell).Text(totalLabel).Bold().FontSize(9.5f);
            table.Cell().Element(BodyCenterCell).Text(FormatNum(totalMaxMarks)).Bold().FontSize(9.5f);

            for (var i = 0; i < displaySlots; i++)
            {
                var val = i < studentTotals.Count ? studentTotals[i] : "";
                table.Cell().Element(BodyCenterCell).Text(val).Bold().FontSize(9.5f);
            }
        });
    }

    private static void DrawCheckbox(IContainer container, bool isChecked)
    {
        var box = container.Width(8.5f).Height(8.5f).Border(0.75f).BorderColor(BorderColor);
        if (isChecked)
        {
            box.Background("#000000").Padding(1.2f)
                .Svg("<svg viewBox=\"0 0 12 12\" xmlns=\"http://www.w3.org/2000/svg\"><path d=\"M2 6.5L4.8 9.2L10 3\" stroke=\"#FFFFFF\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>");
        }
    }

    private static void RenderSignaturesFooter(IContainer container, EvalRecordPdfModel model)
    {
        var hodLabel = string.IsNullOrWhiteSpace(model.DepartmentCode) ? "HOD" : $"HOD {model.DepartmentCode.ToUpperInvariant()}";

        container.PaddingTop(26).Row(row =>
        {
            row.RelativeItem().AlignLeft().Column(c =>
            {
                c.Item().Text("Project Guide").Bold().FontSize(9.5f);
                if (!string.IsNullOrWhiteSpace(model.GuideName))
                    c.Item().PaddingTop(2).Text(model.GuideName).FontSize(8).FontColor("#333333");
            });

            row.RelativeItem().AlignCenter().Column(c =>
            {
                c.Item().AlignCenter().Text("Project Coordinator").Bold().FontSize(9.5f);
                if (!string.IsNullOrWhiteSpace(model.CoordinatorName))
                    c.Item().PaddingTop(2).AlignCenter().Text(model.CoordinatorName).FontSize(8).FontColor("#333333");
            });

            row.RelativeItem().AlignRight().Column(c =>
            {
                c.Item().AlignRight().Text(hodLabel).Bold().FontSize(9.5f);
                if (!string.IsNullOrWhiteSpace(model.HodName))
                    c.Item().PaddingTop(2).AlignRight().Text(model.HodName).FontSize(8).FontColor("#333333");
            });
        });
    }

    private static IContainer HeaderCell(IContainer c) =>
        c.Border(BorderWidth).BorderColor(BorderColor)
         .PaddingVertical(6).PaddingHorizontal(4)
         .AlignCenter().AlignMiddle();

    private static IContainer StudentHeaderCell(IContainer c) =>
        c.Border(BorderWidth).BorderColor(BorderColor)
         .PaddingVertical(6).PaddingHorizontal(3)
         .AlignCenter().AlignMiddle();

    private static IContainer BodyCenterCell(IContainer c) =>
        c.Border(BorderWidth).BorderColor(BorderColor)
         .MinHeight(24)
         .PaddingVertical(5).PaddingHorizontal(4)
         .AlignCenter().AlignMiddle();

    private static IContainer BodyLeftCell(IContainer c) =>
        c.Border(BorderWidth).BorderColor(BorderColor)
         .MinHeight(24)
         .PaddingVertical(5).PaddingHorizontal(6)
         .AlignLeft().AlignMiddle();

    public static string FormatNum(decimal val) =>
        val % 1 == 0 ? val.ToString("0") : val.ToString("0.##");
}
