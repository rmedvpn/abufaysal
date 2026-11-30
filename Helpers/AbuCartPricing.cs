namespace Faysal.Helpers;

public static class AbuCartPricing
{
    public sealed record Quote(QuantityOption Quantity, StrainOption Strain, PaperOption Paper,
        PotencyOption Potency, MixtureOption Mixture, decimal LaborCharge, decimal StrainCharge,
        decimal MixtureCharge, decimal TotalGrams, decimal PotentGrams, decimal MixtureGrams,
        decimal MixturePrice, decimal PotentPrice, decimal TotalPrice, decimal TotalCost, decimal SalePrice)
    {
        public int Units => Quantity.quan.GetValueOrDefault();
        public decimal UnitPrice => TotalPrice / Units;
        public decimal UnitCost => TotalCost / Units;
        public decimal UnitSalePrice => SalePrice / Units;
    }

    public static Quote? Calculate(OrderOptionsSnapshot options, int quan, int strain, int paper, int potency, int mixture)
    {
        if (!options.QuantityOptions.TryGetValue(quan, out var quantity) ||
            quantity is not { is_active: true, quan: int units, labor_cost: decimal laborCost, multiplier: decimal laborMultiplier } ||
            units <= 0 ||
            !options.StrainOptions.TryGetValue(strain, out var strainOption) ||
            strainOption is not { is_active: true, is_deleted: false, gram_cost: decimal strainCost, multiplier: decimal strainMultiplier } ||
            !options.PaperOptions.TryGetValue(paper, out var paperOption) ||
            paperOption is not { is_active: true, gram_in_unit: decimal gramsPerUnit, unit_cost: decimal } ||
            !options.PotencyOptions.TryGetValue(potency, out var potencyOption) ||
            potencyOption is not { is_active: true, potency: decimal ratio } ||
            !options.MixtureOptions.TryGetValue(mixture, out var mixtureOption) ||
            mixtureOption is not { is_active: true, gram_cost: decimal mixtureCost, multiplier: decimal mixtureMultiplier })
            return null;

        decimal laborCharge = laborCost * laborMultiplier;
        decimal strainCharge = strainCost * strainMultiplier;
        decimal mixtureCharge = mixtureCost * mixtureMultiplier;
        decimal totalGrams = units * gramsPerUnit;
        decimal potentGrams = totalGrams * ratio;
        decimal mixtureGrams = totalGrams - potentGrams;
        decimal mixturePrice = mixtureGrams * mixtureCharge;
        decimal potentPrice = potentGrams * strainCharge;
        decimal totalPrice = potentPrice + mixturePrice + laborCharge;
        decimal totalCost = potentGrams * strainCost + mixtureGrams * mixtureCost + laborCost;

        return new Quote(quantity, strainOption, paperOption, potencyOption, mixtureOption,
            laborCharge, strainCharge, mixtureCharge, totalGrams, potentGrams, mixtureGrams,
            mixturePrice, potentPrice, totalPrice, totalCost, Faysal.RoundUpAmount(totalPrice));
    }
}
