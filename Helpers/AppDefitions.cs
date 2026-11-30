using System.Collections.Generic;

namespace Faysal.Helpers;

public sealed class QuantityOption
{
    public int id { get; init; }
    public string? title { get; init; }
    public string? title_e { get; init; }
    public int? quan { get; init; }
    public decimal? labor_cost { get; init; }
    public decimal? multiplier { get; init; }
    public decimal? labor_charge { get; init; }
    public int? labor_min { get; init; }
    public bool? is_active { get; init; }
}

public sealed class StrainOption
{
    public int id { get; init; }
    public string? title { get; init; }
    public string? title_e { get; init; }
    public string? nick { get; init; }
    public string? nick_e { get; init; }
    public string? description { get; init; }
    public string? desc_e { get; init; }
    public int cat_id { get; init; }
    public string? cat_title { get; init; }
    public string? cat_title_e { get; init; }
    public decimal? gram_cost { get; init; }
    public decimal? multiplier { get; init; }
    public decimal? gram_charge { get; init; }
    public decimal? rating { get; init; }
    public decimal? cur_rating { get; init; }
    public bool? is_active { get; init; }
    public bool is_deleted { get; init; }
}

public sealed class PotencyOption
{
    public int id { get; init; }
    public string? title { get; init; }
    public string? title_e { get; init; }
    public string? nick { get; init; }
    public string? nick_e { get; init; }
    public decimal? potency { get; init; }
    public bool? is_active { get; init; }
}

public sealed class MixtureOption
{
    public int id { get; init; }
    public string? title { get; init; }
    public string? title_e { get; init; }
    public int? cat_id { get; init; }
    public string? cat_title { get; init; }
    public string? cat_title_e { get; init; }
    public decimal? gram_cost { get; init; }
    public decimal? multiplier { get; init; }
    public decimal? gram_charge { get; init; }
    public bool? tobacco_free { get; init; }
    public bool? is_tn { get; init; }
    public bool? is_active { get; init; }
}

public sealed class PaperOption
{
    public int id { get; init; }
    public string? title { get; init; }
    public string? title_e { get; init; }
    public string? nick { get; init; }
    public string? nick_e { get; init; }
    public decimal? gram_in_unit { get; init; }
    public decimal? unit_cost { get; init; }
    public bool? is_active { get; init; }
}

public sealed class PaperColor
{
    public int id { get; init; }
    public string? title { get; init; }
    public string? title_e { get; init; }
    public bool? is_active { get; init; }
}

public sealed class OrderOptionsSnapshot
{
    public OrderOptionsSnapshot(
        IReadOnlyDictionary<int, QuantityOption> quantityOptions,
        IReadOnlyDictionary<int, StrainOption> strainOptions,
        IReadOnlyDictionary<int, PotencyOption> potencyOptions,
        IReadOnlyDictionary<int, MixtureOption> mixtureOptions,
        IReadOnlyDictionary<int, PaperOption> paperOptions,
        IReadOnlyDictionary<int, PaperColor> paperColors)
    {
        QuantityOptions = quantityOptions;
        StrainOptions = strainOptions;
        PotencyOptions = potencyOptions;
        MixtureOptions = mixtureOptions;
        PaperOptions = paperOptions;
        PaperColors = paperColors;
    }

    public IReadOnlyDictionary<int, QuantityOption> QuantityOptions { get; }
    public IReadOnlyDictionary<int, StrainOption> StrainOptions { get; }
    public IReadOnlyDictionary<int, PotencyOption> PotencyOptions { get; }
    public IReadOnlyDictionary<int, MixtureOption> MixtureOptions { get; }
    public IReadOnlyDictionary<int, PaperOption> PaperOptions { get; }
    public IReadOnlyDictionary<int, PaperColor> PaperColors { get; }
}