using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using backend.Models.Dtos;

namespace backend.Services;

public record DayValidationResult(
    bool Success,
    string? ErrorMessage = null,
    List<string>? Diagnostics = null
);

public interface IFinalItineraryDayValidationService
{
    Task<DayValidationResult> ValidateAndReconcileItineraryAsync(
        SemiAiGenerationResponse itinerary,
        string destination,
        List<SemiAiFlightDto>? flights = null,
        SemiAiHotelDto? hotel = null,
        List<SemiAiSelectedPlaceDto>? selectedPlaces = null,
        List<CandidatePlaceDto>? verifiedHotels = null,
        List<string>? thingsToAvoid = null,
        CancellationToken cancellationToken = default);
}
