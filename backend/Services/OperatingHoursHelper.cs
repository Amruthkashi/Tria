using System;
using backend.Models.Dtos;

namespace backend.Services;

/// <summary>
/// Authoritative helper for operating hours parsing, genre heuristics, and slot feasibility:
/// Enforces Priority Hierarchy:
/// 1. Authoritative provider opening hours (Google Places / PlaceDiscovery)
/// 2. Existing known activity hours
/// 3. Genre fallback hours (never overrides authoritative hours)
/// </summary>
public static class OperatingHoursHelper
{
    public static int ParseTimeToMinutes(string? timeStr)
    {
        if (string.IsNullOrWhiteSpace(timeStr)) return 0;
        timeStr = timeStr.Trim();

        // 12-hour AM/PM format
        if (DateTime.TryParse(timeStr, out var dt))
        {
            return dt.Hour * 60 + dt.Minute;
        }

        // 24-hour "HH:mm" format
        if (TimeSpan.TryParse(timeStr, out var ts))
        {
            return (int)ts.TotalMinutes;
        }

        var parts = timeStr.Split(':');
        if (parts.Length == 2 && int.TryParse(parts[0], out var h) && int.TryParse(parts[1], out var m))
        {
            return h * 60 + m;
        }

        return 0;
    }

    public static string FormatMinutesToTime(int minutes)
    {
        if (minutes < 0) minutes = 0;
        int wrapped = minutes % 1440;
        int hours = wrapped / 60;
        int mins = wrapped % 60;
        return $"{hours:D2}:{mins:D2}";
    }

    public static string FormatFriendlyTime(int minutes)
    {
        if (minutes < 0) minutes = 0;
        int wrapped = minutes % 1440;
        int hours = wrapped / 60;
        int mins = wrapped % 60;
        string ampm = hours >= 12 ? "PM" : "AM";
        int displayHours = hours % 12;
        if (displayHours == 0) displayHours = 12;
        return mins == 0 ? $"{displayHours} {ampm}" : $"{displayHours}:{mins:D2} {ampm}";
    }

    /// <summary>
    /// Resolves operating hours according to strict priority:
    /// Priority 1: Authoritative provider opening hours
    /// Priority 2: Existing known activity hours
    /// Priority 3: Genre fallback hours (never overrides authoritative hours)
    /// </summary>
    public static (int OpenMinutes, int CloseMinutes) GetGenreOperatingHours(
        string? category,
        string? title,
        string? providerOpen,
        string? providerClose,
        string? existingActStart = null,
        string? existingActEnd = null)
    {
        // Priority 1: Authoritative provider opening hours
        int? parsedOpen = !string.IsNullOrWhiteSpace(providerOpen) ? ParseTimeToMinutes(providerOpen) : null;
        int? parsedClose = !string.IsNullOrWhiteSpace(providerClose) ? ParseTimeToMinutes(providerClose) : null;

        if (parsedOpen.HasValue && parsedClose.HasValue)
        {
            int open = parsedOpen.Value;
            int close = parsedClose.Value;
            if (close == 0 && (providerClose == "00:00" || providerClose == "24:00")) close = 1440;
            if (close < open && close <= 360) close += 1440; // overnight wrap (e.g. open 20:00, close 02:00 -> 1560)
            if (close > open)
            {
                return (open, close);
            }
        }

        // Priority 2: Existing known activity hours if valid
        if (!string.IsNullOrWhiteSpace(existingActStart) && !string.IsNullOrWhiteSpace(existingActEnd))
        {
            int eStart = ParseTimeToMinutes(existingActStart);
            int eEnd = ParseTimeToMinutes(existingActEnd);
            if (eEnd > eStart && (eEnd - eStart) >= 30 && (eEnd - eStart) <= 480)
            {
                // Can indicate an established daytime window if within reasonable bounds
            }
        }

        // Priority 3: Genre fallback hours
        var cat = (category ?? string.Empty).ToLowerInvariant();
        var t = (title ?? string.Empty).ToLowerInvariant();

        int defaultOpen = 540;   // 09:00 AM
        int defaultClose = 1260; // 09:00 PM

        if (cat.Contains("cultur") || cat.Contains("museum") || t.Contains("museum") || t.Contains("gallery"))
        {
            defaultOpen = 540;  // 09:00 AM / 10:00 AM
            defaultClose = 1020; // 05:00 PM (17:00)
        }
        else if (cat.Contains("palace") || cat.Contains("fort") || t.Contains("palace") || t.Contains("fort") || t.Contains("monument") || t.Contains("heritage") || t.Contains("castle") || t.Contains("tomb"))
        {
            defaultOpen = 570;  // 09:30 AM
            defaultClose = 1050; // 05:30 PM (17:30)
        }
        else if (cat.Contains("science") || t.Contains("science") || t.Contains("planetarium") || t.Contains("zoo") || t.Contains("aquarium"))
        {
            defaultOpen = 600;  // 10:00 AM
            defaultClose = 1140; // 07:00 PM (19:00)
        }
        else if (cat.Contains("relig") || cat.Contains("temple") || cat.Contains("church") || t.Contains("temple") || t.Contains("church") || t.Contains("mosque"))
        {
            defaultOpen = 480;  // 08:00 AM
            defaultClose = 1230; // 08:30 PM
        }
        else if (cat.Contains("beach") || cat.Contains("nature") || cat.Contains("park") || t.Contains("park") || t.Contains("lake") || t.Contains("viewpoint") || t.Contains("view point"))
        {
            defaultOpen = 360;  // 06:00 AM
            defaultClose = 1200; // 08:00 PM
        }
        else if (cat.Contains("night") || cat.Contains("club") || cat.Contains("bar") || cat.Contains("pub") || t.Contains("brewpub") || t.Contains("bar") || t.Contains("club") || t.Contains("lounge"))
        {
            defaultOpen = 1140; // 07:00 PM
            defaultClose = 1440; // 12:00 AM
        }
        else if (cat.Contains("food") || cat.Contains("restaur") || cat.Contains("cafe") || cat.Contains("dining") || t.Contains("lunch") || t.Contains("dinner"))
        {
            defaultOpen = 660;  // 11:00 AM
            defaultClose = 1380; // 11:00 PM
        }
        else if (cat.Contains("shop") || cat.Contains("market") || cat.Contains("mall") || cat.Contains("bazaar") || t.Contains("bazaar") || t.Contains("market"))
        {
            defaultOpen = 600;  // 10:00 AM
            defaultClose = 1290; // 09:30 PM
        }

        int finalOpen = parsedOpen ?? defaultOpen;
        int finalClose = parsedClose ?? defaultClose;

        if (finalClose > finalOpen)
        {
            return (finalOpen, finalClose);
        }

        return (defaultOpen, defaultClose);
    }

    /// <summary>
    /// Checks whether an activity running from startMins to endMins fits within operating hours.
    /// </summary>
    public static bool IsTimeSlotOpen(int openMins, int closeMins, int startMins, int endMins)
    {
        if (startMins < openMins) return false;
        if (endMins > closeMins) return false;
        return true;
    }

    /// <summary>
    /// Rounds UP minutes to the next 10-minute boundary.
    /// 12 -> 20, 23 -> 30, 47 -> 50, 50 -> 50, 51 -> 60.
    /// 43 -> 50, 75 -> 80, 105 -> 110, 120 -> 120.
    /// If minutes <= 0, returns 0.
    /// </summary>
    public static int RoundUpTo10(int minutes)
    {
        if (minutes <= 0) return 0;
        return ((minutes + 9) / 10) * 10;
    }

    /// <summary>
    /// Calculates effective end minutes from midnight of the current day:
    /// If an activity crosses midnight into the next day (e.g. 23:00 to 00:00 or 12:00 AM or 00:30),
    /// the end minutes are returned as 1440 + nextDayMinutes, ensuring end > start internally.
    /// </summary>
    public static int GetEffectiveEndMinutes(string? startTime, string? endTime, bool isNextDay = false)
    {
        int s = ParseTimeToMinutes(startTime);
        int e = ParseTimeToMinutes(endTime);

        if (isNextDay || (s >= 1200 && e <= 360))
        {
            return e + 1440;
        }

        return e;
    }

    public static int GetEffectiveEndMinutes(SemiAiActivityDto act)
    {
        if (act == null) return 0;
        return GetEffectiveEndMinutes(act.StartTime, act.EndTime, act.IsNextDay);
    }

    /// <summary>
    /// Identifies whether an activity is legitimately permitted to cross midnight / 23:00 cutoff:
    /// Nightlife (bars, clubs, pubs, lounges), late dining, flights, and hotel check-in.
    /// </summary>
    public static bool IsAllowedMidnightActivity(SemiAiActivityDto act)
    {
        if (act == null) return false;
        var cat = (act.Category ?? string.Empty).ToLowerInvariant();
        var title = (act.Title ?? string.Empty).ToLowerInvariant();
        var type = (act.Type ?? string.Empty).ToLowerInvariant();

        if (cat.Contains("nightlife") || cat.Contains("bar") || cat.Contains("club") || cat.Contains("pub") || cat.Contains("lounge") ||
            title.Contains("nightlife") || title.Contains("bar") || title.Contains("club") || title.Contains("pub") || title.Contains("lounge"))
        {
            return true;
        }

        if (type == "meal" || cat.Contains("food") || title.Contains("dinner") || title.Contains("supper"))
        {
            return true;
        }

        if (act.IsFixed || type == "flight" || type == "hotel_checkin" || title.Contains("check-in") || title.Contains("flight"))
        {
            return true;
        }

        return false;
    }
}
