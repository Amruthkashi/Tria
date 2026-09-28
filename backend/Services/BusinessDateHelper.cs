namespace backend.Services;

/// <summary>
/// Provides authoritative business date resolution for the application.
/// Strictly uses Asia/Kolkata (IST, UTC+05:30) as single source of truth for business and expiry dates.
/// </summary>
public static class BusinessDateHelper
{
    private static readonly TimeSpan IstOffset = TimeSpan.FromMinutes(330); // UTC+05:30

    /// <summary>
    /// Returns the current business calendar date in Asia/Kolkata timezone.
    /// </summary>
    public static DateOnly GetCurrentBusinessDate()
    {
        return DateOnly.FromDateTime(DateTimeOffset.UtcNow.ToOffset(IstOffset).DateTime);
    }

    /// <summary>
    /// Evaluates if a given end date is expired relative to current Asia/Kolkata business date.
    /// EndDate < Today is expired.
    /// EndDate == Today is active/valid.
    /// </summary>
    public static bool IsExpired(DateOnly? endDate)
    {
        if (!endDate.HasValue) return false;
        return endDate.Value < GetCurrentBusinessDate();
    }
}
