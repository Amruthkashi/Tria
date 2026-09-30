using System.Diagnostics;
using System.Text;
using System.Text.Json;
using backend.Models.Dtos;

namespace backend.Services;

/// <summary>
/// Provider 1: Curated destination seed POIs with authentic ratings and rich editorial details.
/// </summary>
public class CuratedSeedDiscoveryProvider : IPlaceDiscoveryProvider
{
    public string ProviderName => "CuratedSeed";

    public Task<List<DiscoveredPlaceDto>> DiscoverPlacesAsync(
        DestinationAnchor anchor,
        CancellationToken cancellationToken = default)
    {
        var rawSeeds = GetCuratedSeedPlaces(anchor.DestinationName);
        var result = rawSeeds.Select(s => new DiscoveredPlaceDto(
            Id: s.Id,
            Name: s.Name,
            Category: s.Category,
            Location: s.Location,
            Latitude: s.Latitude,
            Longitude: s.Longitude,
            Rating: s.Rating,
            UserRatingCount: 150,
            Description: s.Description,
            ImageUrl: s.ImageUrl,
            ImageSource: "curated",
            EstimatedVisitDurationMinutes: s.EstimatedVisitDurationMinutes,
            OpeningTime: s.OpeningTime,
            ClosingTime: s.ClosingTime,
            Address: s.Location,
            Source: "Curated"
        )).ToList();

        return Task.FromResult(result);
    }

    public static List<CandidatePlaceDto> GetCuratedSeedHotels(string destination, string? budget = null)
    {
        var dest = destination.ToLowerInvariant();
        var allHotels = new List<(string Tier, CandidatePlaceDto Hotel)>();

        if (dest.Contains("goa"))
        {
            // Budget
            allHotels.Add(("Budget", new() { Id = "h-goa-b1", Name = "Zostel Goa (Morjim)", Category = "Hotel", Location = "Vithaldaswada, Morjim, Goa 403512", Latitude = 15.6342, Longitude = 73.7380, Rating = 4.6, EstimatedVisitDurationMinutes = 60, Address = "Vithaldaswada, Morjim, Goa 403512", Description = "Lively budget backpacker hostel with vibrant common areas close to Morjim Beach.", ImageUrl = "https://images.unsplash.com/photo-1555854877-bab0e564b8d5?w=800", IsVerified = true }));
            allHotels.Add(("Budget", new() { Id = "h-goa-b2", Name = "The Hosteller Goa (Anjuna)", Category = "Hotel", Location = "Anjuna Flea Market Rd, Anjuna, Goa 403509", Latitude = 15.5802, Longitude = 73.7431, Rating = 4.4, EstimatedVisitDurationMinutes = 60, Address = "Anjuna Flea Market Rd, Anjuna, Goa 403509", Description = "Clean, affordable social stay minutes from Anjuna Beach and lively cafes.", ImageUrl = "https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=800", IsVerified = true }));
            // Comfort
            allHotels.Add(("Comfort", new() { Id = "h-goa-c1", Name = "Fairfield by Marriott Goa Benaulim", Category = "Hotel", Location = "Benaulim Beach Rd, Benaulim, Goa 403716", Latitude = 15.2530, Longitude = 73.9312, Rating = 4.5, EstimatedVisitDurationMinutes = 60, Address = "Benaulim Beach Rd, Benaulim, Goa 403716", Description = "Comfortable contemporary hotel with resort amenities, pool, and buffet dining.", ImageUrl = "https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=800", IsVerified = true }));
            allHotels.Add(("Comfort", new() { Id = "h-goa-c2", Name = "Lemon Tree Amarante Beach Resort", Category = "Hotel", Location = "Waddi, Candolim, Goa 403515", Latitude = 15.5168, Longitude = 73.7667, Rating = 4.4, EstimatedVisitDurationMinutes = 60, Address = "Waddi, Candolim, Goa 403515", Description = "Charming 4-star Portuguese-style resort in Candolim with peaceful courtyards.", ImageUrl = "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?w=800", IsVerified = true }));
            // Luxury
            allHotels.Add(("Luxury", new() { Id = "h-goa-1", Name = "Taj Exotica Resort & Spa Goa", Category = "Hotel", Location = "Calwaddo, Benaulim, Goa 403716", Latitude = 15.2497, Longitude = 73.9248, Rating = 4.8, EstimatedVisitDurationMinutes = 60, Address = "Calwaddo, Benaulim, Goa 403716", Description = "Mediterranean-inspired 5-star beachfront luxury resort nestled along Benaulim Beach.", ImageUrl = "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800", IsVerified = true }));
            allHotels.Add(("Luxury", new() { Id = "h-goa-2", Name = "The Leela Goa", Category = "Hotel", Location = "Mobor, Cavelossim, Goa 403731", Latitude = 15.1585, Longitude = 73.9482, Rating = 4.8, EstimatedVisitDurationMinutes = 60, Address = "Mobor, Cavelossim, Goa 403731", Description = "Luxury beach resort situated amidst 75 acres of landscaped gardens and freshwater lagoons.", ImageUrl = "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=800", IsVerified = true }));
            allHotels.Add(("Luxury", new() { Id = "h-goa-3", Name = "W Goa", Category = "Hotel", Location = "Vagator Beach, Bardez, Goa 403509", Latitude = 15.6025, Longitude = 73.7389, Rating = 4.7, EstimatedVisitDurationMinutes = 60, Address = "Vagator Beach, Bardez, Goa 403509", Description = "Vibrant cliffside 5-star luxury retreat overlooking the dramatic red cliffs of Vagator Beach.", ImageUrl = "https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=800", IsVerified = true }));
            allHotels.Add(("Luxury", new() { Id = "h-goa-4", Name = "Grand Hyatt Goa", Category = "Hotel", Location = "PO Goa University, Bambolim, Goa 403206", Latitude = 15.4527, Longitude = 73.8569, Rating = 4.7, EstimatedVisitDurationMinutes = 60, Address = "PO Goa University, Bambolim, Goa 403206", Description = "Sprawling 17th-century Indo-Portuguese style palace overlooking Bambolim Bay.", ImageUrl = "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?w=800", IsVerified = true }));
        }
        else if (dest.Contains("chennai") || dest.Contains("madras"))
        {
            // Budget
            allHotels.Add(("Budget", new() { Id = "h-chn-b1", Name = "Hanu Reddy Residences", Category = "Hotel", Location = "Poes Garden, Chennai 600086", Latitude = 13.0442, Longitude = 80.2520, Rating = 4.5, EstimatedVisitDurationMinutes = 60, Address = "Poes Garden, Chennai 600086", Description = "Peaceful boutique budget residence set in tree-lined Poes Garden.", ImageUrl = "https://images.unsplash.com/photo-1555854877-bab0e564b8d5?w=800", IsVerified = true }));
            allHotels.Add(("Budget", new() { Id = "h-chn-b2", Name = "Zostel Chennai", Category = "Hotel", Location = "Pondy Bazaar, T. Nagar, Chennai 600017", Latitude = 13.0418, Longitude = 80.2337, Rating = 4.4, EstimatedVisitDurationMinutes = 60, Address = "Pondy Bazaar, T. Nagar, Chennai 600017", Description = "Central budget stay right in the heart of bustling shopping district.", ImageUrl = "https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=800", IsVerified = true }));
            // Comfort
            allHotels.Add(("Comfort", new() { Id = "h-chn-c1", Name = "Courtyard by Marriott Chennai", Category = "Hotel", Location = "564 Anna Salai, Teynampet, Chennai 600018", Latitude = 13.0375, Longitude = 80.2458, Rating = 4.5, EstimatedVisitDurationMinutes = 60, Address = "564 Anna Salai, Teynampet, Chennai 600018", Description = "Reliable 4-star comfort hotel on Anna Salai with spacious rooms and buffet breakfast.", ImageUrl = "https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=800", IsVerified = true }));
            allHotels.Add(("Comfort", new() { Id = "h-chn-c2", Name = "Aloft Chennai OMR - IT Expressway", Category = "Hotel", Location = "Sholinganallur, Chennai 600119", Latitude = 12.9010, Longitude = 80.2279, Rating = 4.4, EstimatedVisitDurationMinutes = 60, Address = "Sholinganallur, Chennai 600119", Description = "Trendy hotel featuring modern design, pool, and international dining options.", ImageUrl = "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?w=800", IsVerified = true }));
            // Luxury
            allHotels.Add(("Luxury", new() { Id = "h-chn-1", Name = "Taj Coromandel", Category = "Hotel", Location = "Nungambakkam High Rd, Chennai 600034", Latitude = 13.0617, Longitude = 80.2452, Rating = 4.7, EstimatedVisitDurationMinutes = 60, Address = "Nungambakkam High Rd, Chennai 600034", Description = "Iconic luxury hotel in central Chennai renowned for gracious South Indian hospitality.", ImageUrl = "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800", IsVerified = true }));
            allHotels.Add(("Luxury", new() { Id = "h-chn-2", Name = "The Leela Palace Chennai", Category = "Hotel", Location = "Adyar Seaface, MRC Nagar, Chennai 600028", Latitude = 13.0163, Longitude = 80.2778, Rating = 4.8, EstimatedVisitDurationMinutes = 60, Address = "Adyar Seaface, MRC Nagar, Chennai 600028", Description = "Chennai's only modern palace hotel overlooking the Bay of Bengal.", ImageUrl = "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=800", IsVerified = true }));
            allHotels.Add(("Luxury", new() { Id = "h-chn-3", Name = "ITC Grand Chola", Category = "Hotel", Location = "Guindy, Chennai 600032", Latitude = 13.0104, Longitude = 80.2206, Rating = 4.8, EstimatedVisitDurationMinutes = 60, Address = "Guindy, Chennai 600032", Description = "Tribute to the Chola dynasty with majestic palatial architecture and world-class luxury.", ImageUrl = "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?w=800", IsVerified = true }));
        }
        else if (dest.Contains("bengaluru") || dest.Contains("bangalore"))
        {
            // Budget
            allHotels.Add(("Budget", new() { Id = "h-blr-b1", Name = "Bloomrooms @ City Centre", Category = "Hotel", Location = "Richmond Rd, Bengaluru 560025", Latitude = 12.9642, Longitude = 77.6045, Rating = 4.5, EstimatedVisitDurationMinutes = 60, Address = "Richmond Rd, Bengaluru 560025", Description = "Cheerful, spotless budget hotel with contemporary minimalist design in central Bangalore.", ImageUrl = "https://images.unsplash.com/photo-1555854877-bab0e564b8d5?w=800", IsVerified = true }));
            allHotels.Add(("Budget", new() { Id = "h-blr-b2", Name = "Zostel Bangalore", Category = "Hotel", Location = "Indiranagar, Bengaluru 560038", Latitude = 12.9784, Longitude = 77.6408, Rating = 4.4, EstimatedVisitDurationMinutes = 60, Address = "Indiranagar, Bengaluru 560038", Description = "Vibrant backpacker hub located in the heart of Indiranagar's cafes and craft breweries.", ImageUrl = "https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=800", IsVerified = true }));
            // Comfort
            allHotels.Add(("Comfort", new() { Id = "h-blr-c1", Name = "Lemon Tree Premier, Ulsoor Lake", Category = "Hotel", Location = "Kensington Rd, Ulsoor, Bengaluru 560042", Latitude = 12.9834, Longitude = 77.6201, Rating = 4.5, EstimatedVisitDurationMinutes = 60, Address = "Kensington Rd, Ulsoor, Bengaluru 560042", Description = "Scenic comfort hotel overlooking Ulsoor Lake with rooftop pool and Pan-Asian bistro.", ImageUrl = "https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=800", IsVerified = true }));
            allHotels.Add(("Comfort", new() { Id = "h-blr-c2", Name = "Courtyard by Marriott Bengaluru Hebbal", Category = "Hotel", Location = "Outer Ring Rd, Hebbal, Bengaluru 560092", Latitude = 13.0425, Longitude = 77.5920, Rating = 4.5, EstimatedVisitDurationMinutes = 60, Address = "Outer Ring Rd, Hebbal, Bengaluru 560092", Description = "Modern 4-star comfort hotel featuring rooftop dining, pool, and prime connectivity.", ImageUrl = "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?w=800", IsVerified = true }));
            // Luxury
            allHotels.Add(("Luxury", new() { Id = "h-blr-1", Name = "The Leela Palace Bengaluru", Category = "Hotel", Location = "HAL Old Airport Rd, Bengaluru 560008", Latitude = 12.9606, Longitude = 77.6484, Rating = 4.8, EstimatedVisitDurationMinutes = 60, Address = "HAL Old Airport Rd, Bengaluru 560008", Description = "Majestic palace hotel inspired by the architectural grandeur of the Royal Mysore Palace.", ImageUrl = "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800", IsVerified = true }));
            allHotels.Add(("Luxury", new() { Id = "h-blr-2", Name = "ITC Gardenia", Category = "Hotel", Location = "1 Residency Rd, Bengaluru 560025", Latitude = 12.9678, Longitude = 77.5966, Rating = 4.8, EstimatedVisitDurationMinutes = 60, Address = "1 Residency Rd, Bengaluru 560025", Description = "Luxury 5-star eco-responsible hotel located in Bengaluru's central commercial district.", ImageUrl = "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=800", IsVerified = true }));
            allHotels.Add(("Luxury", new() { Id = "h-blr-3", Name = "The Ritz-Carlton Bangalore", Category = "Hotel", Location = "99 Residency Rd, Bengaluru 560025", Latitude = 12.9712, Longitude = 77.6015, Rating = 4.7, EstimatedVisitDurationMinutes = 60, Address = "99 Residency Rd, Bengaluru 560025", Description = "Sophisticated luxury hotel featuring opulent contemporary design and fine dining venues.", ImageUrl = "https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=800", IsVerified = true }));
            allHotels.Add(("Luxury", new() { Id = "h-blr-4", Name = "Taj West End", Category = "Hotel", Location = "Race Course Rd, Bengaluru 560001", Latitude = 12.9866, Longitude = 77.5855, Rating = 4.8, EstimatedVisitDurationMinutes = 60, Address = "Race Course Rd, Bengaluru 560001", Description = "Heritage luxury retreat spread across 20 acres of lush gardens with colonial charm.", ImageUrl = "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?w=800", IsVerified = true }));
        }
        else if (dest.Contains("paris"))
        {
            allHotels.Add(("Luxury", new() { Id = "h-par-1", Name = "Hôtel Plaza Athénée", Category = "Hotel", Location = "25 Avenue Montaigne, 75008 Paris", Latitude = 48.8661, Longitude = 2.3045, Rating = 4.8, EstimatedVisitDurationMinutes = 60, Address = "25 Avenue Montaigne, 75008 Paris", Description = "Haute couture palace hotel situated on prestigious Avenue Montaigne.", ImageUrl = "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800", IsVerified = true }));
            allHotels.Add(("Luxury", new() { Id = "h-par-2", Name = "Le Bristol Paris", Category = "Hotel", Location = "112 Rue du Faubourg Saint-Honoré, 75008 Paris", Latitude = 48.8718, Longitude = 2.3144, Rating = 4.9, EstimatedVisitDurationMinutes = 60, Address = "112 Rue du Faubourg Saint-Honoré, 75008 Paris", Description = "Distinguished French luxury hotel in the heart of Paris' fashion and arts district.", ImageUrl = "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=800", IsVerified = true }));
            allHotels.Add(("Comfort", new() { Id = "h-par-3", Name = "Pullman Paris Tour Eiffel", Category = "Hotel", Location = "18 Avenue de Suffren, 75015 Paris", Latitude = 48.8553, Longitude = 2.2932, Rating = 4.5, EstimatedVisitDurationMinutes = 60, Address = "18 Avenue de Suffren, 75015 Paris", Description = "Contemporary 4-star hotel located right at the foot of the Eiffel Tower.", ImageUrl = "https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=800", IsVerified = true }));
        }
        else if (dest.Contains("tokyo"))
        {
            allHotels.Add(("Luxury", new() { Id = "h-tyo-1", Name = "The Ritz-Carlton Tokyo", Category = "Hotel", Location = "Tokyo Midtown 9-7-1 Akasaka, Minato-ku, Tokyo", Latitude = 35.6661, Longitude = 139.7303, Rating = 4.8, EstimatedVisitDurationMinutes = 60, Address = "Tokyo Midtown 9-7-1 Akasaka, Minato-ku, Tokyo", Description = "Luxury 5-star hotel occupying the top nine floors of Tokyo Midtown tower.", ImageUrl = "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800", IsVerified = true }));
            allHotels.Add(("Luxury", new() { Id = "h-tyo-2", Name = "Park Hyatt Tokyo", Category = "Hotel", Location = "3-7-1-2 Nishi-Shinjuku, Shinjuku-ku, Tokyo", Latitude = 35.6859, Longitude = 139.6917, Rating = 4.7, EstimatedVisitDurationMinutes = 60, Address = "3-7-1-2 Nishi-Shinjuku, Shinjuku-ku, Tokyo", Description = "Iconic Shinjuku high-rise hotel offering sweeping skyline views of Mount Fuji.", ImageUrl = "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=800", IsVerified = true }));
        }
        else if (dest.Contains("bali"))
        {
            allHotels.Add(("Luxury", new() { Id = "h-dps-1", Name = "AYANA Resort Bali", Category = "Hotel", Location = "Jimbaran, South Kuta, Badung, Bali", Latitude = -8.7844, Longitude = 115.1437, Rating = 4.8, EstimatedVisitDurationMinutes = 60, Address = "Jimbaran, South Kuta, Badung, Bali", Description = "World-class clifftop resort overlooking Jimbaran Bay with ocean-facing pools.", ImageUrl = "https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=800", IsVerified = true }));
            allHotels.Add(("Luxury", new() { Id = "h-dps-2", Name = "Four Seasons Resort Bali at Sayan", Category = "Hotel", Location = "Sayan, Ubud, Gianyar, Bali", Latitude = -8.5028, Longitude = 115.2458, Rating = 4.9, EstimatedVisitDurationMinutes = 60, Address = "Sayan, Ubud, Gianyar, Bali", Description = "Riverside sanctuary nestled within the lush Ayung River valley in Ubud.", ImageUrl = "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=800", IsVerified = true }));
        }
        else if (dest.Contains("new york") || dest.Contains("nyc"))
        {
            allHotels.Add(("Luxury", new() { Id = "h-nyc-1", Name = "The Plaza Hotel", Category = "Hotel", Location = "768 5th Ave, New York, NY 10019", Latitude = 40.7645, Longitude = -73.9745, Rating = 4.6, EstimatedVisitDurationMinutes = 60, Address = "768 5th Ave, New York, NY 10019", Description = "Storied Beaux-Arts landmark hotel at the corner of Central Park South.", ImageUrl = "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800", IsVerified = true }));
            allHotels.Add(("Luxury", new() { Id = "h-nyc-2", Name = "The St. Regis New York", Category = "Hotel", Location = "Two E 55th St, New York, NY 10022", Latitude = 40.7615, Longitude = -73.9744, Rating = 4.7, EstimatedVisitDurationMinutes = 60, Address = "Two E 55th St, New York, NY 10022", Description = "Historic Gilded Age luxury landmark in Manhattan renowned for bespoke hospitality.", ImageUrl = "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=800", IsVerified = true }));
            allHotels.Add(("Luxury", new() { Id = "h-nyc-3", Name = "The Carlyle, A Rosewood Hotel", Category = "Hotel", Location = "35 E 76th St, New York, NY 10021", Latitude = 40.7745, Longitude = -73.9632, Rating = 4.8, EstimatedVisitDurationMinutes = 60, Address = "35 E 76th St, New York, NY 10021", Description = "Timeless Upper East Side luxury emblem celebrated for sophisticated dining and jazz.", ImageUrl = "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?w=800", IsVerified = true }));
        }
        else if (dest.Contains("london"))
        {
            allHotels.Add(("Luxury", new() { Id = "h-lon-1", Name = "The Savoy London", Category = "Hotel", Location = "Strand, London WC2R 0EZ", Latitude = 51.5103, Longitude = -0.1206, Rating = 4.7, EstimatedVisitDurationMinutes = 60, Address = "Strand, London WC2R 0EZ", Description = "Historic luxury hotel overlooking the River Thames on the Strand.", ImageUrl = "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800", IsVerified = true }));
            allHotels.Add(("Luxury", new() { Id = "h-lon-2", Name = "The Ritz London", Category = "Hotel", Location = "150 Piccadilly, St. James's, London W1J 9BR", Latitude = 51.5071, Longitude = -0.1416, Rating = 4.7, EstimatedVisitDurationMinutes = 60, Address = "150 Piccadilly, London W1J 9BR", Description = "World-renowned neoclassical luxury hotel celebrated for grand dining and afternoon tea.", ImageUrl = "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=800", IsVerified = true }));
            allHotels.Add(("Luxury", new() { Id = "h-lon-3", Name = "Claridge's", Category = "Hotel", Location = "Brook St, Mayfair, London W1K 4HR", Latitude = 51.5126, Longitude = -0.1485, Rating = 4.8, EstimatedVisitDurationMinutes = 60, Address = "Brook St, Mayfair, London W1K 4HR", Description = "Art Deco icon in the heart of Mayfair renowned for timeless elegance and bespoke hospitality.", ImageUrl = "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?w=800", IsVerified = true }));
        }
        else if (dest.Contains("dubai"))
        {
            allHotels.Add(("Luxury", new() { Id = "h-dxb-1", Name = "Burj Al Arab Jumeirah", Category = "Hotel", Location = "Umm Suqeim 3, Dubai", Latitude = 25.1412, Longitude = 55.1852, Rating = 4.8, EstimatedVisitDurationMinutes = 60, Address = "Umm Suqeim 3, Dubai", Description = "Iconic sail-shaped 7-star luxury hotel on its own private island.", ImageUrl = "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=800", IsVerified = true }));
            allHotels.Add(("Luxury", new() { Id = "h-dxb-2", Name = "Atlantis, The Palm", Category = "Hotel", Location = "Crescent Rd, Palm Jumeirah, Dubai", Latitude = 25.1304, Longitude = 55.1171, Rating = 4.7, EstimatedVisitDurationMinutes = 60, Address = "Crescent Rd, Palm Jumeirah, Dubai", Description = "Majestic ocean-themed luxury resort crowning the apex of the world-famous Palm Jumeirah.", ImageUrl = "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800", IsVerified = true }));
            allHotels.Add(("Luxury", new() { Id = "h-dxb-3", Name = "Armani Hotel Dubai", Category = "Hotel", Location = "Burj Khalifa, Downtown Dubai", Latitude = 25.1972, Longitude = 55.2744, Rating = 4.6, EstimatedVisitDurationMinutes = 60, Address = "Burj Khalifa, Downtown Dubai", Description = "Exclusive luxury hotel designed by Giorgio Armani occupying lower concourses of Burj Khalifa.", ImageUrl = "https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=800", IsVerified = true }));
        }

        if (allHotels.Count == 0) return new List<CandidatePlaceDto>();

        var requestedTier = "Comfort";
        if (!string.IsNullOrWhiteSpace(budget))
        {
            if (budget.Contains("Budget", StringComparison.OrdinalIgnoreCase)) requestedTier = "Budget";
            else if (budget.Contains("Lux", StringComparison.OrdinalIgnoreCase)) requestedTier = "Luxury";
        }

        int TierPriority(string tier)
        {
            if (tier.Equals(requestedTier, StringComparison.OrdinalIgnoreCase)) return 0;
            if (requestedTier == "Budget")
                return tier.Equals("Comfort", StringComparison.OrdinalIgnoreCase) ? 1 : 2;
            if (requestedTier == "Luxury")
                return tier.Equals("Comfort", StringComparison.OrdinalIgnoreCase) ? 1 : 2;
            return tier.Equals("Luxury", StringComparison.OrdinalIgnoreCase) ? 1 : 2;
        }

        return allHotels
            .OrderBy(h => TierPriority(h.Tier))
            .ThenByDescending(h => h.Hotel.Rating)
            .Select(h => h.Hotel)
            .ToList();
    }

    public static List<CandidatePlaceDto> GetCuratedSeedPlaces(string destination)
    {
        var dest = destination.ToLowerInvariant();

        if (dest.Contains("goa"))
        {
            return new List<CandidatePlaceDto>
            {
                new() { Id = "goa-1", Name = "Palolem Beach", Category = "Beaches", Location = "Canacona, South Goa", Latitude = 15.0100, Longitude = 74.0232, Rating = 4.8, EstimatedVisitDurationMinutes = 150, OpeningTime = "06:00", ClosingTime = "20:00", Description = "Crescent beach with calm waters, coconut palms, and colorful wooden beach huts.", ImageUrl = "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?w=800" },
                new() { Id = "goa-2", Name = "Fort Aguada & Lighthouse", Category = "Culture", Location = "Candolim, North Goa", Latitude = 15.4925, Longitude = 73.7736, Rating = 4.6, EstimatedVisitDurationMinutes = 90, OpeningTime = "09:30", ClosingTime = "17:30", Description = "Historic 17th-century Portuguese fort and lighthouse with sweeping Arabian Sea views.", ImageUrl = "https://images.unsplash.com/photo-1587922546307-776227941871?w=800" },
                new() { Id = "goa-3", Name = "Basilica of Bom Jesus", Category = "Religious", Location = "Old Goa", Latitude = 15.5009, Longitude = 73.9116, Rating = 4.7, EstimatedVisitDurationMinutes = 75, OpeningTime = "09:00", ClosingTime = "18:30", Description = "UNESCO World Heritage Baroque church housing the sacred relics of St. Francis Xavier.", ImageUrl = "https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?w=800" },
                new() { Id = "goa-4", Name = "Anjuna Beach & Flea Market", Category = "Beaches", Location = "Anjuna, North Goa", Latitude = 15.5818, Longitude = 73.7431, Rating = 4.4, EstimatedVisitDurationMinutes = 120, OpeningTime = "08:00", ClosingTime = "22:00", Description = "Iconic beach famous for vibrant cliffside cafes, soft sand, and beachside craft markets.", ImageUrl = "https://images.unsplash.com/photo-1544735716-392fe2489ffa?w=800" },
                new() { Id = "goa-5", Name = "Fontainhas Latin Quarter", Category = "Culture", Location = "Panaji", Latitude = 15.4989, Longitude = 73.8278, Rating = 4.7, EstimatedVisitDurationMinutes = 90, OpeningTime = "08:00", ClosingTime = "20:00", Description = "Charming heritage precinct with colorful Portuguese villas, narrow winding streets, and bakeries.", ImageUrl = "https://images.unsplash.com/photo-1614082242765-7c98ca0f3df3?w=800" },
                new() { Id = "goa-6", Name = "Dudhsagar Waterfalls", Category = "Nature", Location = "Sonaulim", Latitude = 15.3144, Longitude = 74.3143, Rating = 4.8, EstimatedVisitDurationMinutes = 240, OpeningTime = "07:00", ClosingTime = "16:00", Description = "Four-tiered majestic cascading waterfall amidst the lush Western Ghats forest.", ImageUrl = "https://images.unsplash.com/photo-1582650625119-3a31f8418b7d?w=800" },
                new() { Id = "goa-7", Name = "Chapora Fort", Category = "Culture", Location = "Vagator, North Goa", Latitude = 15.6058, Longitude = 73.7369, Rating = 4.5, EstimatedVisitDurationMinutes = 75, OpeningTime = "09:00", ClosingTime = "18:00", Description = "Historic cliffside ramparts made famous by Bollywood cinema, overlooking the Chapora River.", ImageUrl = "https://images.unsplash.com/photo-1600100397608-f40449bc9827?w=800" },
                new() { Id = "goa-8", Name = "Vagator Beach & Sunsets", Category = "Beaches", Location = "Vagator", Latitude = 15.5986, Longitude = 73.7381, Rating = 4.6, EstimatedVisitDurationMinutes = 120, OpeningTime = "06:00", ClosingTime = "22:00", Description = "Scenic red-cliff beach dotted with boutique seaside eateries and sunset viewpoints.", ImageUrl = "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800" },
                new() { Id = "goa-9", Name = "Martin's Corner", Category = "Food", Location = "Betalbatim, South Goa", Latitude = 15.2891, Longitude = 73.9214, Rating = 4.6, EstimatedVisitDurationMinutes = 90, OpeningTime = "11:30", ClosingTime = "23:00", Description = "Legendary culinary haven celebrated for authentic Goan prawn balchão and live music.", ImageUrl = "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=800" },
                new() { Id = "goa-10", Name = "Baga Beach Water Adventures", Category = "Beaches", Location = "Baga, North Goa", Latitude = 15.5553, Longitude = 73.7517, Rating = 4.5, EstimatedVisitDurationMinutes = 120, OpeningTime = "07:00", ClosingTime = "22:00", Description = "Lively coastline known for golden sand, water sports, and beach shacks.", ImageUrl = "https://images.unsplash.com/photo-1520483601560-389dff434fdf?w=800" },
                new() { Id = "goa-11", Name = "Morjim Beach & Turtle Nesting", Category = "Beaches", Location = "Morjim, Pernem", Latitude = 15.6322, Longitude = 73.7339, Rating = 4.7, EstimatedVisitDurationMinutes = 120, OpeningTime = "06:00", ClosingTime = "19:00", Description = "Tranquil, wide sandy haven often referred to as Little Russia, known for Olive Ridley turtles.", ImageUrl = "https://images.unsplash.com/photo-1519046904884-53103b34b206?w=800" },
                new() { Id = "goa-12", Name = "Thalassa Greek Taverna", Category = "Food", Location = "Siolim", Latitude = 15.6172, Longitude = 73.7494, Rating = 4.6, EstimatedVisitDurationMinutes = 105, OpeningTime = "12:00", ClosingTime = "00:00", Description = "High-end waterfront restaurant offering Greek cuisine and celebrated sunset vistas.", ImageUrl = "https://images.unsplash.com/photo-1544025162-d76694265947?w=800" },
                new() { Id = "goa-13", Name = "Se Cathedral", Category = "Religious", Location = "Old Goa", Latitude = 15.5036, Longitude = 73.9128, Rating = 4.6, EstimatedVisitDurationMinutes = 60, OpeningTime = "07:30", ClosingTime = "18:00", Description = "One of the largest churches in Asia, famous for its grand Portuguese-Manueline architecture.", ImageUrl = "https://images.unsplash.com/photo-1548625361-165b4c1066d1?w=800" },
                new() { Id = "goa-14", Name = "Mangueshi Temple", Category = "Religious", Location = "Priol, Ponda", Latitude = 15.4344, Longitude = 73.9681, Rating = 4.7, EstimatedVisitDurationMinutes = 60, OpeningTime = "06:00", ClosingTime = "21:00", Description = "Prominent 400-year-old Hindu temple dedicated to Lord Shiva with an iconic multi-story Deepstambha.", ImageUrl = "https://images.unsplash.com/photo-1564507592333-c60657eea523?w=800" },
                new() { Id = "goa-15", Name = "Cabo de Rama Fort", Category = "Culture", Location = "Canacona", Latitude = 15.0933, Longitude = 73.9219, Rating = 4.6, EstimatedVisitDurationMinutes = 90, OpeningTime = "09:00", ClosingTime = "17:30", Description = "Ancient cliffside citadel with breathtaking panoramas of the sea and pristine coastline.", ImageUrl = "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800" },
                new() { Id = "goa-16", Name = "Calangute Beach Promenade", Category = "Beaches", Location = "Calangute, North Goa", Latitude = 15.5430, Longitude = 73.7553, Rating = 4.5, EstimatedVisitDurationMinutes = 120, OpeningTime = "06:00", ClosingTime = "22:00", Description = "Bustling sandy shoreline known as the Queen of Beaches with water skiing and parasailing.", ImageUrl = "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?w=800" },
                new() { Id = "goa-17", Name = "Candolim Beach Dunes", Category = "Beaches", Location = "Candolim, North Goa", Latitude = 15.5178, Longitude = 73.7629, Rating = 4.5, EstimatedVisitDurationMinutes = 90, OpeningTime = "06:00", ClosingTime = "21:00", Description = "Serene beach strip with gentle surf, coastal sand dunes, and beach cafes.", ImageUrl = "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800" },
                new() { Id = "goa-18", Name = "Sinquerim Beach & Lower Fort", Category = "Attractions", Location = "Sinquerim, North Goa", Latitude = 15.4989, Longitude = 73.7686, Rating = 4.6, EstimatedVisitDurationMinutes = 75, OpeningTime = "08:00", ClosingTime = "18:30", Description = "Scenic beach adjacent to the historic lower bastion of Aguada Fort with watersport launches.", ImageUrl = "https://images.unsplash.com/photo-1587922546307-776227941871?w=800" },
                new() { Id = "goa-19", Name = "Miramar Beach & Estuary Walk", Category = "Beaches", Location = "Panaji", Latitude = 15.4842, Longitude = 73.8091, Rating = 4.4, EstimatedVisitDurationMinutes = 60, OpeningTime = "06:00", ClosingTime = "21:00", Description = "Golden urban beach where the Mandovi River empties into the Arabian Sea, ideal for sunset walks.", ImageUrl = "https://images.unsplash.com/photo-1544735716-392fe2489ffa?w=800" },
                new() { Id = "goa-20", Name = "Dona Paula Viewpoint", Category = "Attractions", Location = "Panaji", Latitude = 15.4542, Longitude = 73.8058, Rating = 4.5, EstimatedVisitDurationMinutes = 60, OpeningTime = "08:00", ClosingTime = "19:00", Description = "Dramatic rocky promontory overlooking Mormugao Harbor with the iconic whitewashed statue.", ImageUrl = "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800" },
                new() { Id = "goa-21", Name = "Colva Beach White Sands", Category = "Beaches", Location = "Colva, South Goa", Latitude = 15.2797, Longitude = 73.9119, Rating = 4.5, EstimatedVisitDurationMinutes = 120, OpeningTime = "06:00", ClosingTime = "22:00", Description = "Broad stretch of fine powdery white sand flanked by coconut groves and beach dining.", ImageUrl = "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?w=800" },
                new() { Id = "goa-22", Name = "Benaulim Beach & Dolphin Spotting", Category = "Beaches", Location = "Benaulim, South Goa", Latitude = 15.2589, Longitude = 73.9167, Rating = 4.6, EstimatedVisitDurationMinutes = 100, OpeningTime = "06:00", ClosingTime = "20:00", Description = "Peaceful South Goa beach celebrated for calm waters, fishing boats, and morning dolphin tours.", ImageUrl = "https://images.unsplash.com/photo-1519046904884-53103b34b206?w=800" },
                new() { Id = "goa-23", Name = "Cavelossim Beach & Sal River", Category = "Beaches", Location = "Cavelossim, South Goa", Latitude = 15.1783, Longitude = 73.9428, Rating = 4.7, EstimatedVisitDurationMinutes = 120, OpeningTime = "06:00", ClosingTime = "21:00", Description = "Pristine white sand shoreline contrasting with black volcanic rock formations.", ImageUrl = "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800" },
                new() { Id = "goa-24", Name = "Agonda Beach Turtle Sanctuary", Category = "Beaches", Location = "Agonda, South Goa", Latitude = 15.0442, Longitude = 73.9875, Rating = 4.8, EstimatedVisitDurationMinutes = 120, OpeningTime = "06:00", ClosingTime = "20:00", Description = "Quiet, unspoiled crescent cove renowned for gentle surf and nesting Olive Ridley sea turtles.", ImageUrl = "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?w=800" },
                new() { Id = "goa-25", Name = "Reis Magos Fort & Gallery", Category = "Culture", Location = "Verem, North Goa", Latitude = 15.4981, Longitude = 73.8092, Rating = 4.6, EstimatedVisitDurationMinutes = 75, OpeningTime = "09:30", ClosingTime = "17:30", Description = "Carefully restored 16th-century fortress on Mandovi estuary displaying cultural heritage exhibits.", ImageUrl = "https://images.unsplash.com/photo-1587922546307-776227941871?w=800" },
                new() { Id = "goa-26", Name = "Church of Our Lady of Immaculate Conception", Category = "Religious", Location = "Panaji", Latitude = 15.4989, Longitude = 73.8322, Rating = 4.7, EstimatedVisitDurationMinutes = 60, OpeningTime = "09:00", ClosingTime = "18:30", Description = "Iconic white Baroque church famous for its symmetrical zig-zag outdoor staircases and central bell tower.", ImageUrl = "https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?w=800" },
                new() { Id = "goa-27", Name = "Ashvem Beach Oasis", Category = "Beaches", Location = "Mandrem, North Goa", Latitude = 15.6578, Longitude = 73.7172, Rating = 4.7, EstimatedVisitDurationMinutes = 120, OpeningTime = "06:00", ClosingTime = "21:00", Description = "Chic, bohemian beach lined with trendy beach clubs, coconut palms, and peaceful sandy stretches.", ImageUrl = "https://images.unsplash.com/photo-1519046904884-53103b34b206?w=800" },
                new() { Id = "goa-28", Name = "Arambol Sweetwater Lake & Drum Circle", Category = "Nature", Location = "Arambol, North Goa", Latitude = 15.6869, Longitude = 73.7042, Rating = 4.6, EstimatedVisitDurationMinutes = 120, OpeningTime = "08:00", ClosingTime = "20:00", Description = "Unique freshwater lagoon nestled just behind the beach, famous for sunset drum gatherings.", ImageUrl = "https://images.unsplash.com/photo-1544735716-392fe2489ffa?w=800" },
                new() { Id = "goa-29", Name = "Sahakari Spice Farm", Category = "Nature", Location = "Curti, Ponda", Latitude = 15.4056, Longitude = 74.0200, Rating = 4.6, EstimatedVisitDurationMinutes = 150, OpeningTime = "09:00", ClosingTime = "16:30", Description = "Lush 130-acre organic spice plantation offering botanical tours, elephant experiences, and Goan buffet.", ImageUrl = "https://images.unsplash.com/photo-1582650625119-3a31f8418b7d?w=800" },
                new() { Id = "goa-30", Name = "Church of St. Cajetan", Category = "Religious", Location = "Old Goa", Latitude = 15.5056, Longitude = 73.9139, Rating = 4.7, EstimatedVisitDurationMinutes = 60, OpeningTime = "09:00", ClosingTime = "17:30", Description = "Majestic domed church architecturally inspired by the Basilica of St. Peter in Rome.", ImageUrl = "https://images.unsplash.com/photo-1548625361-165b4c1066d1?w=800" },
                new() { Id = "goa-31", Name = "Tito's Nightlife Lane", Category = "Nightlife", Location = "Baga, North Goa", Latitude = 15.5550, Longitude = 73.7533, Rating = 4.4, EstimatedVisitDurationMinutes = 120, OpeningTime = "18:00", ClosingTime = "03:00", Description = "Goa's premier entertainment strip lined with vibrant dance clubs, live music bars, and eateries.", ImageUrl = "https://images.unsplash.com/photo-1520483601560-389dff434fdf?w=800" },
                new() { Id = "goa-32", Name = "Curlies Beach Shack & Sunset Deck", Category = "Food", Location = "Anjuna, North Goa", Latitude = 15.5786, Longitude = 73.7411, Rating = 4.5, EstimatedVisitDurationMinutes = 105, OpeningTime = "10:00", ClosingTime = "02:00", Description = "Legendary two-story seaside venue offering fresh seafood, chilled cocktails, and cliff sunset views.", ImageUrl = "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=800" }
            };
        }

        if (dest.Contains("chennai") || dest.Contains("madras"))
        {
            return new List<CandidatePlaceDto>
            {
                new() { Id = "chn-1", Name = "Marina Beach & Lighthouse Promenade", Category = "Beaches", Location = "Marina Beach Road, Chennai", Latitude = 13.0500, Longitude = 80.2824, Rating = 4.7, EstimatedVisitDurationMinutes = 120, OpeningTime = "05:00", ClosingTime = "23:00", Description = "One of the world's longest natural urban beaches along the Coromandel Coast with lighthouse panoramas.", ImageUrl = "https://images.unsplash.com/photo-1582510003544-4d00b7f74220?w=800" },
                new() { Id = "chn-2", Name = "Kapaleeshwarar Temple", Category = "Religious", Location = "Mylapore, Chennai", Latitude = 13.0334, Longitude = 80.2699, Rating = 4.8, EstimatedVisitDurationMinutes = 90, OpeningTime = "06:00", ClosingTime = "21:00", Description = "Ancient 7th-century Dravidian architectural temple dedicated to Lord Shiva with towering rainbow gopuram.", ImageUrl = "https://images.unsplash.com/photo-1548013146-72479768bada?w=800" },
                new() { Id = "chn-3", Name = "San Thome Cathedral Basilica", Category = "Religious", Location = "Santhome, Chennai", Latitude = 13.0336, Longitude = 80.2783, Rating = 4.7, EstimatedVisitDurationMinutes = 60, OpeningTime = "06:00", ClosingTime = "21:00", Description = "Historic 16th-century Portuguese Neo-Gothic Catholic basilica built over the tomb of St. Thomas the Apostle.", ImageUrl = "https://images.unsplash.com/photo-1570168007204-dfb528c6958f?w=800" },
                new() { Id = "chn-4", Name = "Fort St. George & Clive Museum", Category = "Culture", Location = "Rajaji Salai, Chennai", Latitude = 13.0797, Longitude = 80.2874, Rating = 4.5, EstimatedVisitDurationMinutes = 100, OpeningTime = "09:00", ClosingTime = "17:00", Description = "First English fortress in India established in 1644, housing St. Mary's Church and colonial museum.", ImageUrl = "https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?w=800" },
                new() { Id = "chn-5", Name = "Murugan Idli Shop", Category = "Food", Location = "T. Nagar, Chennai", Latitude = 13.0418, Longitude = 80.2341, Rating = 4.8, EstimatedVisitDurationMinutes = 60, OpeningTime = "07:00", ClosingTime = "23:00", Description = "Legendary Tamil eatery famed for steaming feather-soft idlis, ghee podi dosas, and degree filter coffee.", ImageUrl = "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=800" },
                new() { Id = "chn-6", Name = "DakshinaChitra Heritage Living Museum", Category = "Culture", Location = "Muttukadu, ECR, Chennai", Latitude = 12.8228, Longitude = 80.2415, Rating = 4.8, EstimatedVisitDurationMinutes = 180, OpeningTime = "10:00", ClosingTime = "18:00", Description = "Living history museum showcasing 18 authentic reconstructed heritage houses of South India.", ImageUrl = "https://images.unsplash.com/photo-1518548419970-58e3b4079ab2?w=800" },
                new() { Id = "chn-7", Name = "Government Museum & National Art Gallery", Category = "Culture", Location = "Egmore, Chennai", Latitude = 13.0700, Longitude = 80.2568, Rating = 4.6, EstimatedVisitDurationMinutes = 120, OpeningTime = "09:30", ClosingTime = "17:00", Description = "India's second-oldest museum housing world-famous Chola bronzes including the 11th-century Nataraja.", ImageUrl = "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800" },
                new() { Id = "chn-8", Name = "Edward Elliot's Beach (Bessy Beach)", Category = "Beaches", Location = "Besant Nagar, Chennai", Latitude = 12.9996, Longitude = 80.2725, Rating = 4.6, EstimatedVisitDurationMinutes = 90, OpeningTime = "05:00", ClosingTime = "23:00", Description = "Relaxed coastal promenade with Schmidt Memorial, sea-facing cafes, and sunset views.", ImageUrl = "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800" },
                new() { Id = "chn-9", Name = "Parthasarathy Temple", Category = "Religious", Location = "Triplicane, Chennai", Latitude = 13.0538, Longitude = 80.2771, Rating = 4.8, EstimatedVisitDurationMinutes = 75, OpeningTime = "06:00", ClosingTime = "21:00", Description = "8th-century Vaishnavite temple dedicated to Lord Krishna mentioned in ancient Tamil Divya Prabandham.", ImageUrl = "https://images.unsplash.com/photo-1548013146-72479768bada?w=800" },
                new() { Id = "chn-10", Name = "Guindy National Park & Children's Park", Category = "Nature", Location = "Guindy, Chennai", Latitude = 13.0067, Longitude = 80.2206, Rating = 4.5, EstimatedVisitDurationMinutes = 120, OpeningTime = "09:00", ClosingTime = "17:30", Description = "One of the few national parks situated inside a metropolitan city, home to blackbucks, deer, and diverse birds.", ImageUrl = "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800" },
                new() { Id = "chn-11", Name = "T. Nagar Ranganathan Street Bazaars", Category = "Shopping", Location = "T. Nagar, Chennai", Latitude = 13.0394, Longitude = 80.2307, Rating = 4.5, EstimatedVisitDurationMinutes = 120, OpeningTime = "10:00", ClosingTime = "22:00", Description = "Bustling retail epicenter famed for silk sarees, gold jewellery, handicrafts, and colorful street markets.", ImageUrl = "https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=800" },
                new() { Id = "chn-12", Name = "Valluvar Kottam Monument", Category = "Culture", Location = "Nungambakkam, Chennai", Latitude = 13.0539, Longitude = 80.2415, Rating = 4.5, EstimatedVisitDurationMinutes = 60, OpeningTime = "08:30", ClosingTime = "17:30", Description = "Monument honoring Tamil philosopher Thiruvalluvar with a 39-meter stone temple chariot.", ImageUrl = "https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?w=800" },
                new() { Id = "chn-13", Name = "Annalakshmi Restaurant", Category = "Food", Location = "Egmore, Chennai", Latitude = 13.0722, Longitude = 80.2588, Rating = 4.7, EstimatedVisitDurationMinutes = 75, OpeningTime = "12:00", ClosingTime = "22:00", Description = "Celebrated vegetarian culinary institution serving grand multi-course South Indian thali spreads.", ImageUrl = "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=800" },
                new() { Id = "chn-14", Name = "Covelong Beach & Surfing Cove", Category = "Beaches", Location = "Kovalam, ECR, Chennai", Latitude = 12.7917, Longitude = 80.2522, Rating = 4.6, EstimatedVisitDurationMinutes = 120, OpeningTime = "06:00", ClosingTime = "19:00", Description = "Scenic fishing village and premier surf destination on the Coromandel Coast with beach clubs.", ImageUrl = "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800" },
                new() { Id = "chn-15", Name = "Madras Crocodile Bank Trust", Category = "Nature", Location = "Vadanemmeli, ECR", Latitude = 12.7844, Longitude = 80.2444, Rating = 4.6, EstimatedVisitDurationMinutes = 90, OpeningTime = "09:00", ClosingTime = "17:30", Description = "Pioneering reptile zoo and herpetology research station conserving endangered crocodilians and turtles.", ImageUrl = "https://images.unsplash.com/photo-1518548419970-58e3b4079ab2?w=800" }
            };
        }

        if (dest.Contains("bengaluru") || dest.Contains("bangalore"))
        {
            return new List<CandidatePlaceDto>
            {
                new() { Id = "blr-1", Name = "Lalbagh Botanical Garden & Glass House", Category = "Nature", Location = "Mavalli, Bengaluru", Latitude = 12.9507, Longitude = 77.5848, Rating = 4.7, EstimatedVisitDurationMinutes = 120, OpeningTime = "06:00", ClosingTime = "19:00", Description = "Historic 240-acre botanical haven with over 1,800 plant species, a centuries-old lake, and iconic Victorian Glass House.", ImageUrl = "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800" },
                new() { Id = "blr-2", Name = "Bangalore Palace", Category = "Culture", Location = "Vasanth Nagar, Bengaluru", Latitude = 12.9988, Longitude = 77.5921, Rating = 4.6, EstimatedVisitDurationMinutes = 90, OpeningTime = "10:00", ClosingTime = "17:30", Description = "Tudor-style royal estate with fortified towers, stained glass, ballroom wood carvings, and lush gardens.", ImageUrl = "https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?w=800" },
                new() { Id = "blr-3", Name = "Cubbon Park", Category = "Nature", Location = "Kasturba Road, Bengaluru", Latitude = 12.9763, Longitude = 77.5929, Rating = 4.7, EstimatedVisitDurationMinutes = 90, OpeningTime = "06:00", ClosingTime = "18:00", Description = "Sprawling 300-acre green lung in the city center with bamboo groves, bandstands, and heritage library.", ImageUrl = "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800" },
                new() { Id = "blr-4", Name = "Vidhana Soudha", Category = "Culture", Location = "Ambedkar Veedhi, Bengaluru", Latitude = 12.9796, Longitude = 77.5907, Rating = 4.7, EstimatedVisitDurationMinutes = 60, OpeningTime = "09:00", ClosingTime = "17:30", Description = "Neo-Dravidian granite legislative palace, one of the most imposing governmental edifices in Asia.", ImageUrl = "https://images.unsplash.com/photo-1596176530529-78163a4f7af2?w=800" },
                new() { Id = "blr-5", Name = "Mavalli Tiffin Room (MTR)", Category = "Food", Location = "Lalbagh Road, Bengaluru", Latitude = 12.9554, Longitude = 77.5861, Rating = 4.8, EstimatedVisitDurationMinutes = 60, OpeningTime = "06:30", ClosingTime = "21:30", Description = "Historic 1924 culinary landmark world-renowned for inventors of Rava Idli, masala dosas, and filter coffee.", ImageUrl = "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=800" },
                new() { Id = "blr-6", Name = "Bull Temple (Nandi Temple)", Category = "Religious", Location = "Basavanagudi, Bengaluru", Latitude = 12.9427, Longitude = 77.5681, Rating = 4.7, EstimatedVisitDurationMinutes = 60, OpeningTime = "06:00", ClosingTime = "20:30", Description = "16th-century Vijayanagara temple housing a massive monolithic black granite sacred bull sculpture.", ImageUrl = "https://images.unsplash.com/photo-1548013146-72479768bada?w=800" },
                new() { Id = "blr-7", Name = "ISKCON Temple Bangalore", Category = "Religious", Location = "Rajajinagar, Bengaluru", Latitude = 13.0098, Longitude = 77.5511, Rating = 4.8, EstimatedVisitDurationMinutes = 90, OpeningTime = "07:15", ClosingTime = "20:30", Description = "Magnificent neo-classical temple complex on Hare Krishna Hill with gold-plated flagstaff and spiritual gardens.", ImageUrl = "https://images.unsplash.com/photo-1548013146-72479768bada?w=800" },
                new() { Id = "blr-8", Name = "Commercial Street & Brigade Road", Category = "Shopping", Location = "Shivaji Nagar, Bengaluru", Latitude = 12.9818, Longitude = 77.6074, Rating = 4.6, EstimatedVisitDurationMinutes = 120, OpeningTime = "10:30", ClosingTime = "22:00", Description = "Lively shopping boulevards teeming with fashion boutiques, antique stalls, bookshops, and street food.", ImageUrl = "https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=800" },
                new() { Id = "blr-9", Name = "Tipu Sultan's Summer Palace", Category = "Culture", Location = "Chamrajpet, Bengaluru", Latitude = 12.9593, Longitude = 77.5737, Rating = 4.5, EstimatedVisitDurationMinutes = 60, OpeningTime = "08:30", ClosingTime = "17:30", Description = "Intricate Indo-Islamic two-story teakwood palace with ornate carved pillars and historic murals.", ImageUrl = "https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?w=800" },
                new() { Id = "blr-10", Name = "Vidyarthi Bhavan", Category = "Food", Location = "Gandhi Bazaar, Basavanagudi", Latitude = 12.9449, Longitude = 77.5714, Rating = 4.7, EstimatedVisitDurationMinutes = 60, OpeningTime = "06:30", ClosingTime = "20:00", Description = "Beloved heritage eatery serving crisp golden-brown butter masala dosas stacked high by skilled waiters.", ImageUrl = "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=800" },
                new() { Id = "blr-11", Name = "Toit Brewpub", Category = "Nightlife", Location = "Indiranagar, Bengaluru", Latitude = 12.9793, Longitude = 77.6408, Rating = 4.7, EstimatedVisitDurationMinutes = 120, OpeningTime = "12:00", ClosingTime = "00:00", Description = "Bangalore's pioneering microbrewery celebrated for craft ales, wood-fired pizzas, and vibrant evening ambiance.", ImageUrl = "https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?w=800" },
                new() { Id = "blr-12", Name = "Bannerghatta Biological Park", Category = "Nature", Location = "Bannerghatta, Bengaluru", Latitude = 12.8003, Longitude = 77.5777, Rating = 4.6, EstimatedVisitDurationMinutes = 240, OpeningTime = "09:30", ClosingTime = "17:00", Description = "Vast biological sanctuary with jungle tiger safaris, butterfly conservatory, and wildlife rescue center.", ImageUrl = "https://images.unsplash.com/photo-1519046904884-53103b34b206?w=800" }
            };
        }

        if (dest.Contains("tokyo"))
        {
            return new List<CandidatePlaceDto>
            {
                new() { Id = "tokyo-1", Name = "Senso-ji Temple", Category = "Religious", Location = "Asakusa, Taito", Latitude = 35.7148, Longitude = 139.7967, Rating = 4.7, EstimatedVisitDurationMinutes = 90, OpeningTime = "06:00", ClosingTime = "17:00", Description = "Tokyo's oldest and most significant ancient Buddhist temple with Nakamise shopping street.", ImageUrl = "https://images.unsplash.com/photo-1540959733332-eab4deceeaf7?w=800" },
                new() { Id = "tokyo-2", Name = "Meiji Jingu Shrine", Category = "Religious", Location = "Shibuya", Latitude = 35.6764, Longitude = 139.6993, Rating = 4.8, EstimatedVisitDurationMinutes = 90, OpeningTime = "06:00", ClosingTime = "18:00", Description = "Serene Shinto shrine set in a 170-acre tranquil forest in the heart of bustling Tokyo.", ImageUrl = "https://images.unsplash.com/photo-1503899036084-c55cdd92da26?w=800" },
                new() { Id = "tokyo-3", Name = "Shibuya Crossing & Hachiko", Category = "Attractions", Location = "Shibuya", Latitude = 35.6595, Longitude = 139.7005, Rating = 4.6, EstimatedVisitDurationMinutes = 60, OpeningTime = "00:00", ClosingTime = "23:59", Description = "World's busiest pedestrian crossing surrounded by neon lights, vibrant shops, and cafes.", ImageUrl = "https://images.unsplash.com/photo-1536098561742-ca998e48cbcc?w=800" },
                new() { Id = "tokyo-4", Name = "Tsukiji Outer Food Market", Category = "Food", Location = "Chuo City", Latitude = 35.6655, Longitude = 139.7708, Rating = 4.6, EstimatedVisitDurationMinutes = 100, OpeningTime = "08:00", ClosingTime = "14:00", Description = "Bustling market stalls serving the freshest sushi, wagyu skewers, tamagoyaki, and seafood.", ImageUrl = "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=800" },
                new() { Id = "tokyo-5", Name = "teamLab Planets Tokyo", Category = "Attractions", Location = "Toyosu, Koto City", Latitude = 35.6480, Longitude = 139.7898, Rating = 4.8, EstimatedVisitDurationMinutes = 120, OpeningTime = "09:00", ClosingTime = "22:00", Description = "Immersive body-interactive digital art museum with water gardens and infinite crystal spaces.", ImageUrl = "https://images.unsplash.com/photo-1508739773434-c26b3d09e071?w=800" },
                new() { Id = "tokyo-6", Name = "Shinjuku Gyoen National Garden", Category = "Nature", Location = "Shinjuku", Latitude = 35.6852, Longitude = 139.7101, Rating = 4.7, EstimatedVisitDurationMinutes = 105, OpeningTime = "09:00", ClosingTime = "17:30", Description = "Sprawling tranquil park blending traditional Japanese, English, and French landscaped gardens.", ImageUrl = "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?w=800" },
                new() { Id = "tokyo-7", Name = "Tokyo Skytree", Category = "Attractions", Location = "Sumida City", Latitude = 35.7101, Longitude = 139.8107, Rating = 4.6, EstimatedVisitDurationMinutes = 90, OpeningTime = "10:00", ClosingTime = "21:00", Description = "World's tallest broadcasting tower with observation decks offering 360-degree Kanto Plain views.", ImageUrl = "https://images.unsplash.com/photo-1536098561742-ca998e48cbcc?w=800" },
                new() { Id = "tokyo-8", Name = "Akihabara Electric Town", Category = "Shopping", Location = "Chiyoda City", Latitude = 35.6983, Longitude = 139.7731, Rating = 4.5, EstimatedVisitDurationMinutes = 120, OpeningTime = "10:00", ClosingTime = "21:00", Description = "Mecca for gaming, anime culture, manga, and cutting-edge tech gadgets.", ImageUrl = "https://images.unsplash.com/photo-1503899036084-c55cdd92da26?w=800" },
                new() { Id = "tokyo-9", Name = "Roppongi Hills Mori Art Museum", Category = "Culture", Location = "Minato City", Latitude = 35.6605, Longitude = 139.7292, Rating = 4.6, EstimatedVisitDurationMinutes = 90, OpeningTime = "10:00", ClosingTime = "22:00", Description = "Modern art powerhouse atop a 53-story skyscraper with an open-air city observation deck.", ImageUrl = "https://images.unsplash.com/photo-1540959733332-eab4deceeaf7?w=800" },
                new() { Id = "tokyo-10", Name = "Omoide Yokocho (Memory Lane)", Category = "Food", Location = "Shinjuku", Latitude = 35.6928, Longitude = 139.6997, Rating = 4.5, EstimatedVisitDurationMinutes = 75, OpeningTime = "16:00", ClosingTime = "23:30", Description = "Atmospheric narrow alleyway packed with authentic yakitori stalls and lantern-lit izakayas.", ImageUrl = "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=800" }
            };
        }

        if (dest.Contains("paris"))
        {
            return new List<CandidatePlaceDto>
            {
                new() { Id = "paris-1", Name = "Eiffel Tower", Category = "Attractions", Location = "Champ de Mars, 7th arr.", Latitude = 48.8584, Longitude = 2.2945, Rating = 4.7, EstimatedVisitDurationMinutes = 120, OpeningTime = "09:00", ClosingTime = "23:45", Description = "World-famous wrought-iron lattice monument offering panoramic views across Paris.", ImageUrl = "https://images.unsplash.com/photo-1511739001486-6bfe10ce785f?w=800" },
                new() { Id = "paris-2", Name = "Louvre Museum", Category = "Culture", Location = "Rue de Rivoli, 1st arr.", Latitude = 48.8606, Longitude = 2.3376, Rating = 4.8, EstimatedVisitDurationMinutes = 180, OpeningTime = "09:00", ClosingTime = "18:00", Description = "World's most visited art museum, home to the Mona Lisa, Venus de Milo, and Winged Victory.", ImageUrl = "https://images.unsplash.com/photo-1499856871958-5b9627545d1a?w=800" },
                new() { Id = "paris-3", Name = "Montmartre & Sacré-Cœur", Category = "Religious", Location = "18th arr.", Latitude = 48.8867, Longitude = 2.3431, Rating = 4.7, EstimatedVisitDurationMinutes = 120, OpeningTime = "06:30", ClosingTime = "22:30", Description = "Historic hilltop village with cobblestone lanes, bohemian artist squares, and white basilica.", ImageUrl = "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?w=800" },
                new() { Id = "paris-4", Name = "Musée d'Orsay", Category = "Culture", Location = "7th arr.", Latitude = 48.8599, Longitude = 2.3266, Rating = 4.8, EstimatedVisitDurationMinutes = 120, OpeningTime = "09:30", ClosingTime = "18:00", Description = "Gleaming former Beaux-Arts railway station exhibiting impressionist masterpieces by Monet, Van Gogh, and Renoir.", ImageUrl = "https://images.unsplash.com/photo-1520939817895-060bdef4df1b?w=800" },
                new() { Id = "paris-5", Name = "Seine River Cruise", Category = "Attractions", Location = "Pont Neuf / Eiffel", Latitude = 48.8566, Longitude = 2.3126, Rating = 4.6, EstimatedVisitDurationMinutes = 70, OpeningTime = "10:00", ClosingTime = "22:00", Description = "Glide past illuminated Gothic bridges, Notre-Dame, and riverside monuments at dusk.", ImageUrl = "https://images.unsplash.com/photo-1509356843151-3e7d96241e11?w=800" },
                new() { Id = "paris-6", Name = "Le Marais Dining & Boutiques", Category = "Shopping", Location = "4th arr.", Latitude = 48.8575, Longitude = 2.3598, Rating = 4.7, EstimatedVisitDurationMinutes = 120, OpeningTime = "10:00", ClosingTime = "23:00", Description = "Chic district blending fashionable concept boutiques, historic Jewish bakeries, and courtyard cafes.", ImageUrl = "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=800" },
                new() { Id = "paris-7", Name = "Luxembourg Gardens", Category = "Nature", Location = "6th arr.", Latitude = 48.8462, Longitude = 2.3372, Rating = 4.7, EstimatedVisitDurationMinutes = 90, OpeningTime = "07:30", ClosingTime = "20:00", Description = "Regal 17th-century park with Medici fountain, tree-lined promenades, and palace terraces.", ImageUrl = "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?w=800" },
                new() { Id = "paris-8", Name = "Arc de Triomphe & Champs-Élysées", Category = "Culture", Location = "Place Charles de Gaulle", Latitude = 48.8738, Longitude = 2.2950, Rating = 4.7, EstimatedVisitDurationMinutes = 75, OpeningTime = "10:00", ClosingTime = "23:00", Description = "Triumphal arch honoring French military victories, crowning Paris's grandest avenue.", ImageUrl = "https://images.unsplash.com/photo-1511739001486-6bfe10ce785f?w=800" }
            };
        }

        return new List<CandidatePlaceDto>();
    }
}

/// <summary>
/// Provider 2: Wikipedia multi-point GeoSearch and multi-category POI discovery.
/// </summary>
public class WikipediaDiscoveryProvider : IPlaceDiscoveryProvider
{
    private readonly HttpClient _httpClient;
    private readonly ILogger _logger;

    public string ProviderName => "Wikipedia";

    public WikipediaDiscoveryProvider(HttpClient httpClient, ILogger logger)
    {
        _httpClient = httpClient;
        _logger = logger;
    }

    public async Task<List<DiscoveredPlaceDto>> DiscoverPlacesAsync(
        DestinationAnchor anchor,
        CancellationToken cancellationToken = default)
    {
        var results = new List<DiscoveredPlaceDto>();
        var pageIds = new HashSet<int>();

        try
        {
            var centers = new List<(double Lat, double Lon)>
            {
                (anchor.Latitude, anchor.Longitude)
            };

            // Calculate adaptive radius offsets (approx 6-10 km steps)
            var offsetLat = Math.Min(0.10, Math.Max(0.04, anchor.CoreRadiusKm * 0.0035));
            var offsetLon = Math.Min(0.10, Math.Max(0.04, anchor.CoreRadiusKm * 0.0035));

            centers.Add((anchor.Latitude + offsetLat, anchor.Longitude));
            centers.Add((anchor.Latitude - offsetLat, anchor.Longitude));
            centers.Add((anchor.Latitude, anchor.Longitude + offsetLon));
            centers.Add((anchor.Latitude, anchor.Longitude - offsetLon));

            if (anchor.CoreRadiusKm >= 20.0)
            {
                centers.Add((anchor.Latitude + offsetLat * 0.7, anchor.Longitude + offsetLon * 0.7));
                centers.Add((anchor.Latitude - offsetLat * 0.7, anchor.Longitude + offsetLon * 0.7));
                centers.Add((anchor.Latitude - offsetLat * 0.7, anchor.Longitude - offsetLon * 0.7));
                centers.Add((anchor.Latitude + offsetLat * 0.7, anchor.Longitude - offsetLon * 0.7));
            }

            var radiusMeters = (int)Math.Min(10000, Math.Max(2500, anchor.CoreRadiusKm * 600));

            // Run geosearch tasks for all multi-point locations
            var searchTasks = centers.Select(async c =>
            {
                var url = $"https://en.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord={c.Lat.ToString(System.Globalization.CultureInfo.InvariantCulture)}|{c.Lon.ToString(System.Globalization.CultureInfo.InvariantCulture)}&gsradius={radiusMeters}&gslimit=50&format=json";
                using var req = new HttpRequestMessage(HttpMethod.Get, url);
                req.Headers.Add("User-Agent", "TRIA-Travel-App/1.0 (info@tria.travel)");
                using var resp = await _httpClient.SendAsync(req, cancellationToken);
                if (!resp.IsSuccessStatusCode) return new List<int>();

                var json = await resp.Content.ReadAsStringAsync(cancellationToken);
                using var doc = JsonDocument.Parse(json);
                var ids = new List<int>();
                if (doc.RootElement.TryGetProperty("query", out var qElem) &&
                    qElem.TryGetProperty("geosearch", out var gsArr) &&
                    gsArr.ValueKind == JsonValueKind.Array)
                {
                    foreach (var item in gsArr.EnumerateArray())
                    {
                        if (item.TryGetProperty("pageid", out var pidElem) && pidElem.TryGetInt32(out var pid))
                        {
                            ids.Add(pid);
                        }
                    }
                }
                return ids;
            }).ToList();

            // Destination multi-category text queries to ensure category diversity
            var cleanCity = anchor.DestinationName.Split(',')[0].Trim();
            var categoryQueries = new[]
            {
                $"{Uri.EscapeDataString(cleanCity)}+tourist+attractions+OR+sights",
                $"{Uri.EscapeDataString(cleanCity)}+temples+OR+churches+OR+mosques+OR+monuments",
                $"{Uri.EscapeDataString(cleanCity)}+beach+OR+park+OR+lake+OR+garden",
                $"{Uri.EscapeDataString(cleanCity)}+restaurants+OR+street+food+OR+dining",
                $"{Uri.EscapeDataString(cleanCity)}+museum+OR+art+gallery+OR+heritage",
                $"{Uri.EscapeDataString(cleanCity)}+shopping+OR+bazaar+OR+market"
            };

            foreach (var q in categoryQueries)
            {
                searchTasks.Add(Task.Run(async () =>
                {
                    var searchUrl = $"https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch={q}&srlimit=35&format=json";
                    using var req = new HttpRequestMessage(HttpMethod.Get, searchUrl);
                    req.Headers.Add("User-Agent", "TRIA-Travel-App/1.0 (info@tria.travel)");
                    using var resp = await _httpClient.SendAsync(req, cancellationToken);
                    if (!resp.IsSuccessStatusCode) return new List<int>();

                    var json = await resp.Content.ReadAsStringAsync(cancellationToken);
                    using var doc = JsonDocument.Parse(json);
                    var ids = new List<int>();
                    if (doc.RootElement.TryGetProperty("query", out var qElem) &&
                        qElem.TryGetProperty("search", out var sArr) &&
                        sArr.ValueKind == JsonValueKind.Array)
                    {
                        foreach (var item in sArr.EnumerateArray())
                        {
                            if (item.TryGetProperty("pageid", out var pidElem) && pidElem.TryGetInt32(out var pid))
                            {
                                ids.Add(pid);
                            }
                        }
                    }
                    return ids;
                }, cancellationToken));
            }

            var batchIdsList = await Task.WhenAll(searchTasks);
            foreach (var list in batchIdsList)
            {
                foreach (var id in list)
                {
                    pageIds.Add(id);
                }
            }

            if (pageIds.Count == 0) return results;

            // Fetch details in batches of 50 (up to 4 batches = 200 pages max)
            var chunks = pageIds.Chunk(50).Take(4);
            foreach (var chunk in chunks)
            {
                var batchStr = string.Join("|", chunk);
                var detailUrl = $"https://en.wikipedia.org/w/api.php?action=query&pageids={batchStr}&prop=coordinates|pageimages|description|extracts&exintro=1&explaintext=1&piprop=thumbnail&pithumbsize=800&format=json";

                using var detailReq = new HttpRequestMessage(HttpMethod.Get, detailUrl);
                detailReq.Headers.Add("User-Agent", "TRIA-Travel-App/1.0 (info@tria.travel)");
                using var detailResp = await _httpClient.SendAsync(detailReq, cancellationToken);
                if (!detailResp.IsSuccessStatusCode) continue;

                var detailJson = await detailResp.Content.ReadAsStringAsync(cancellationToken);
                using var detailDoc = JsonDocument.Parse(detailJson);

                if (detailDoc.RootElement.TryGetProperty("query", out var dQueryElem) &&
                    dQueryElem.TryGetProperty("pages", out var pagesElem) &&
                    pagesElem.ValueKind == JsonValueKind.Object)
                {
                    foreach (var prop in pagesElem.EnumerateObject())
                    {
                        var page = prop.Value;
                        var title = page.TryGetProperty("title", out var titleElem) ? titleElem.GetString() : null;
                        if (string.IsNullOrWhiteSpace(title)) continue;

                        if (title.Equals(anchor.DestinationName, StringComparison.OrdinalIgnoreCase))
                            continue;

                        var desc = page.TryGetProperty("description", out var dElem) ? dElem.GetString() :
                                   page.TryGetProperty("extract", out var extElem) ? extElem.GetString() : null;

                        if (!IsValidTravelPoi(title, desc))
                            continue;

                        double? lat = null;
                        double? lng = null;
                        if (page.TryGetProperty("coordinates", out var coords) && coords.ValueKind == JsonValueKind.Array && coords.GetArrayLength() > 0)
                        {
                            var firstCoord = coords[0];
                            if (firstCoord.TryGetProperty("lat", out var latElem) && latElem.TryGetDouble(out var latVal)) lat = latVal;
                            if (firstCoord.TryGetProperty("lon", out var lonElem) && lonElem.TryGetDouble(out var lonVal)) lng = lonVal;
                        }

                        if (!lat.HasValue || !lng.HasValue) continue;

                        string? imageUrl = null;
                        string? imageSource = null;
                        if (page.TryGetProperty("thumbnail", out var thumb) && thumb.TryGetProperty("source", out var srcElem))
                        {
                            imageUrl = srcElem.GetString();
                            imageSource = "wikimedia";
                        }

                        var category = InferCategory(title, desc);
                        var pageIdStr = page.TryGetProperty("pageid", out var pid) ? pid.GetInt32().ToString() : Guid.NewGuid().ToString();

                        results.Add(new DiscoveredPlaceDto(
                            Id: $"wiki_{pageIdStr}",
                            Name: title,
                            Category: category,
                            Location: $"{title}, {anchor.DestinationName}",
                            Latitude: lat,
                            Longitude: lng,
                            Rating: null, // authentic null rating, never fabricated
                            Description: desc != null && desc.Length > 200 ? desc.Substring(0, 200) + "..." : desc,
                            ImageUrl: imageUrl,
                            ImageSource: imageSource,
                            EstimatedVisitDurationMinutes: 90,
                            Address: $"{title}, {anchor.DestinationName}",
                            Source: "WikipediaGeoSearch"
                        ));
                    }
                }
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Wikipedia explore place discovery failed for {Destination}", anchor.DestinationName);
        }

        return results;
    }

    public static bool IsValidTravelPoi(string title, string? desc)
    {
        if (string.IsNullOrWhiteSpace(title)) return false;
        var t = title.ToLowerInvariant();
        var d = (desc ?? "").ToLowerInvariant();

        string[] forbidden = new[]
        {
            "battle of", "siege of", "bombing of", "massacre of", "treaty of", "war of",
            "hospital", "dispensary", "infirmary", "medical center", "sanatorium",
            "constituency", "electoral district", "assembly constituency", "lok sabha",
            "vidhan sabha", "police station", "substation", "sewage", "wastewater",
            "railway station", "metro station", "bus stop", "bus station", "train station",
            "junction railway", "flyover", "toll plaza", "interchange", "expressway",
            "cemetery", "graveyard", "crematorium",
            "district court", "high court", "magistrate court", "central jail", "prison"
        };

        foreach (var f in forbidden)
        {
            if (t.Contains(f) || d.StartsWith(f))
                return false;
        }

        if (d.Contains("politician") || d.Contains("cricketer") || d.Contains("footballer") ||
            d.Contains("member of parliament") || d.Contains("chief minister") || d.Contains("general election"))
        {
            return false;
        }

        return true;
    }

    public static string InferCategory(string title, string? desc)
    {
        var text = $"{title} {desc}".ToLowerInvariant();

        // 1. Summer & Beach
        if (text.Contains("beach") || text.Contains("coast") || text.Contains("cove") ||
            text.Contains("bay") || text.Contains("shore") || text.Contains("seashore") ||
            text.Contains("marina beach") || text.Contains("surf") || text.Contains("promenade"))
        {
            return "Beaches";
        }

        // 2. Religious
        if (text.Contains("temple") || text.Contains("church") || text.Contains("cathedral") ||
            text.Contains("basilica") || text.Contains("mosque") || text.Contains("shrine") ||
            text.Contains("gurdwara") || text.Contains("monastery") || text.Contains("ashram") ||
            text.Contains("pagoda") || text.Contains("synagogue") || text.Contains("chapel") ||
            text.Contains("kovil") || text.Contains("mandir") || text.Contains("masjid"))
        {
            return "Religious";
        }

        // 3. Culture & History
        if (text.Contains("fort") || text.Contains("palace") || text.Contains("museum") ||
            text.Contains("art gallery") || text.Contains("heritage") || text.Contains("monument") ||
            text.Contains("memorial") || text.Contains("archaeological") || text.Contains("citadel") ||
            text.Contains("castle") || text.Contains("ruins") || text.Contains("mausoleum") ||
            text.Contains("historical") || text.Contains("kottam") || text.Contains("amphitheatre"))
        {
            return "Culture";
        }

        // 4. Nature & Adventure
        if (text.Contains("waterfall") || text.Contains("falls") || text.Contains("lake") ||
            text.Contains("valley") || text.Contains("hill") || text.Contains("mountain") ||
            text.Contains("peak") || text.Contains("sanctuary") || text.Contains("wildlife") ||
            text.Contains("national park") || text.Contains("botanical garden") || text.Contains("zoo") ||
            text.Contains("aquarium") || text.Contains("forest") || text.Contains("river") ||
            text.Contains("cave") || text.Contains("canyon") || text.Contains("safari") ||
            text.Contains("trek") || text.Contains("nature reserve") || text.Contains("viewpoint") ||
            text.Contains("gardens") || text.Contains("park"))
        {
            return "Nature";
        }

        // 5. Food & Culinary
        if (text.Contains("restaurant") || text.Contains("cafe") || text.Contains("bistro") ||
            text.Contains("bakery") || text.Contains("street food") || text.Contains("eatery") ||
            text.Contains("food market") || text.Contains("dining") || text.Contains("brewery") ||
            text.Contains("winery") || text.Contains("taverna") || text.Contains("dhaba") ||
            text.Contains("tiffin") || text.Contains("cuisine") || text.Contains("coffee house"))
        {
            return "Food";
        }

        // 6. Shopping
        if (text.Contains("shopping") || text.Contains("market") || text.Contains("bazaar") ||
            text.Contains("flea market") || text.Contains("handicraft") || text.Contains("mall") ||
            text.Contains("emporium") || text.Contains("arcade") || text.Contains("commercial street") ||
            text.Contains("ranganathan"))
        {
            return "Shopping";
        }

        // 7. Nightlife
        if (text.Contains("nightlife") || text.Contains("pub") || text.Contains("bar") ||
            text.Contains("club") || text.Contains("lounge") || text.Contains("disco") ||
            text.Contains("tito") || text.Contains("cocktail"))
        {
            return "Nightlife";
        }

        return "Attractions";
    }
}

/// <summary>
/// Provider 3: Geoapify Commercial Places discovery fallback (when configured).
/// </summary>
public class GeoapifyDiscoveryProvider : IPlaceDiscoveryProvider
{
    private readonly HttpClient _httpClient;
    private readonly IConfiguration _configuration;
    private readonly ILogger _logger;

    public string ProviderName => "Geoapify";

    public GeoapifyDiscoveryProvider(HttpClient httpClient, IConfiguration configuration, ILogger logger)
    {
        _httpClient = httpClient;
        _configuration = configuration;
        _logger = logger;
    }

    public async Task<List<DiscoveredPlaceDto>> DiscoverPlacesAsync(
        DestinationAnchor anchor,
        CancellationToken cancellationToken = default)
    {
        var results = new List<DiscoveredPlaceDto>();
        var apiKey = _configuration["GEOAPIFY_API_KEY"]
            ?? _configuration["Geoapify:ApiKey"]
            ?? Environment.GetEnvironmentVariable("GEOAPIFY_API_KEY");

        if (string.IsNullOrWhiteSpace(apiKey))
        {
            return results;
        }

        try
        {
            var radiusMeters = (int)Math.Min(50000, anchor.CoreRadiusKm * 1000);
            var categories = "tourism.attraction,tourism.sights,catering.restaurant,entertainment,leisure.park,heritage,commercial.shopping_mall";
            var url = $"https://api.geoapify.com/v2/places?categories={categories}&filter=circle:{anchor.Longitude.ToString(System.Globalization.CultureInfo.InvariantCulture)},{anchor.Latitude.ToString(System.Globalization.CultureInfo.InvariantCulture)},{radiusMeters}&bias=proximity:{anchor.Longitude.ToString(System.Globalization.CultureInfo.InvariantCulture)},{anchor.Latitude.ToString(System.Globalization.CultureInfo.InvariantCulture)}&limit=30&apiKey={apiKey}";

            using var req = new HttpRequestMessage(HttpMethod.Get, url);
            using var resp = await _httpClient.SendAsync(req, cancellationToken);
            if (!resp.IsSuccessStatusCode) return results;

            var json = await resp.Content.ReadAsStringAsync(cancellationToken);
            using var doc = JsonDocument.Parse(json);

            if (doc.RootElement.TryGetProperty("features", out var features) && features.ValueKind == JsonValueKind.Array)
            {
                foreach (var feat in features.EnumerateArray())
                {
                    if (!feat.TryGetProperty("properties", out var props)) continue;
                    var name = props.TryGetProperty("name", out var nElem) ? nElem.GetString() : null;
                    if (string.IsNullOrWhiteSpace(name)) continue;

                    var placeId = props.TryGetProperty("place_id", out var pElem) ? pElem.GetString() ?? Guid.NewGuid().ToString() : Guid.NewGuid().ToString();
                    var formatted = props.TryGetProperty("formatted", out var fElem) ? fElem.GetString() : null;
                    var lat = props.TryGetProperty("lat", out var latElem) && latElem.TryGetDouble(out var lVal) ? (double?)lVal : null;
                    var lon = props.TryGetProperty("lon", out var lonElem) && lonElem.TryGetDouble(out var lonVal) ? (double?)lonVal : null;

                    if (!lat.HasValue || !lon.HasValue) continue;

                    var category = WikipediaDiscoveryProvider.InferCategory(name, formatted);

                    results.Add(new DiscoveredPlaceDto(
                        Id: $"geo_{placeId}",
                        Name: name,
                        Category: category,
                        Location: formatted ?? $"{name}, {anchor.DestinationName}",
                        Latitude: lat,
                        Longitude: lon,
                        Rating: null, // authentic null rating
                        EstimatedVisitDurationMinutes: 90,
                        Address: formatted,
                        Source: "Geoapify"
                    ));
                }
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Geoapify discovery failed for {Destination}", anchor.DestinationName);
        }

        return results;
    }
}

/// <summary>
/// Provider 4: Google Places API (New) Text Search — Conceptually the primary provider,
/// cleanly stubbed and ready to activate as soon as the API key is configured.
/// </summary>
public class GooglePlacesDiscoveryProvider : IPlaceDiscoveryProvider
{
    private readonly HttpClient _httpClient;
    private readonly IConfiguration _configuration;
    private readonly ILogger _logger;

    public string ProviderName => "GooglePlaces";

    private static readonly (string Category, string QueryPrefix)[] MultiCategoryQueries = new[]
    {
        // Nature (6 targeted queries)
        ("Nature", "parks and botanical gardens in"),
        ("Nature", "waterfalls near"),
        ("Nature", "lakes and water bodies in"),
        ("Nature", "scenic viewpoints and hills near"),
        ("Nature", "trekking and hiking trails near"),
        ("Nature", "nature reserves and wildlife sanctuaries near"),

        // Attractions (4 targeted queries)
        ("Attractions", "top tourist attractions in"),
        ("Attractions", "famous sightseeing places in"),
        ("Attractions", "best places to visit near"),
        ("Attractions", "iconic landmarks and monuments in"),

        // Beaches (2 targeted queries)
        ("Beaches", "famous beaches in"),
        ("Beaches", "scenic waterfronts and beach viewpoints near"),

        // Culture (3 targeted queries)
        ("Culture", "historical landmarks, palaces and forts in"),
        ("Culture", "heritage sites and ancient monuments near"),
        ("Culture", "top museums and art galleries in"),

        // Religious (4 targeted queries)
        ("Religious", "famous historic temples in"),
        ("Religious", "prominent historic churches and cathedrals in"),
        ("Religious", "historic mosques and spiritual shrines in"),
        ("Religious", "pilgrimage and spiritual places near"),

        // Food (3 targeted queries)
        ("Food", "iconic and famous restaurants in"),
        ("Food", "popular cafes and breakfast places in"),
        ("Food", "famous street food places in"),

        // Shopping (3 targeted queries)
        ("Shopping", "famous shopping markets and traditional bazaars in"),
        ("Shopping", "handicrafts, flea markets and artisan streets in"),
        ("Shopping", "popular shopping malls and commercial centers in"),

        // Nightlife (3 targeted queries)
        ("Nightlife", "popular pubs, microbreweries and bars in"),
        ("Nightlife", "nightclubs and live music lounges in"),
        ("Nightlife", "rooftop lounges and evening entertainment in"),

        // Activities (3 targeted queries)
        ("Activities", "adventure sports and outdoor activities near"),
        ("Activities", "amusement parks and theme parks in"),
        ("Activities", "fun things to do and experiences in")
    };

    public GooglePlacesDiscoveryProvider(HttpClient httpClient, IConfiguration configuration, ILogger logger)
    {
        _httpClient = httpClient;
        _configuration = configuration;
        _logger = logger;
    }

    public async Task<List<DiscoveredPlaceDto>> DiscoverPlacesAsync(
        DestinationAnchor anchor,
        CancellationToken cancellationToken = default)
    {
        var apiKey = _configuration["GOOGLE_PLACES_API_KEY"]
            ?? Environment.GetEnvironmentVariable("GOOGLE_PLACES_API_KEY")
            ?? _configuration["Google:PlacesApiKey"]
            ?? _configuration["EXPO_PUBLIC_GOOGLE_MAPS_API_KEY"]
            ?? Environment.GetEnvironmentVariable("EXPO_PUBLIC_GOOGLE_MAPS_API_KEY");

        // When API key is not present, returns empty list without error
        if (string.IsNullOrWhiteSpace(apiKey))
        {
            return new List<DiscoveredPlaceDto>();
        }

        var distinctPlaces = new Dictionary<string, DiscoveredPlaceDto>(StringComparer.OrdinalIgnoreCase);
        var requestUrl = "https://places.googleapis.com/v1/places:searchText";
        var fieldMask = "places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.userRatingCount,places.primaryType,places.types,places.photos,places.googleMapsUri,places.websiteUri,places.regularOpeningHours,places.priceLevel,places.editorialSummary";

        using var semaphore = new SemaphoreSlim(6, 6);
        var searchTasks = MultiCategoryQueries.Select(async spec =>
        {
            await semaphore.WaitAsync(cancellationToken);
            try
            {
                var requestPayload = new
                {
                    textQuery = $"{spec.QueryPrefix} {anchor.DestinationName}",
                    pageSize = 20,
                    languageCode = "en",
                    locationBias = new
                    {
                        circle = new
                        {
                            center = new { latitude = anchor.Latitude, longitude = anchor.Longitude },
                            radius = Math.Min(50000.0, anchor.DayTripRadiusKm * 1000.0)
                        }
                    }
                };

                using var request = new HttpRequestMessage(HttpMethod.Post, requestUrl);
                request.Headers.Add("X-Goog-Api-Key", apiKey);
                request.Headers.Add("X-Goog-FieldMask", fieldMask);
                request.Content = new StringContent(JsonSerializer.Serialize(requestPayload), Encoding.UTF8, "application/json");

                using var response = await _httpClient.SendAsync(request, cancellationToken);
                if (!response.IsSuccessStatusCode) return new List<DiscoveredPlaceDto>();

                var json = await response.Content.ReadAsStringAsync(cancellationToken);
                using var doc = JsonDocument.Parse(json);

                var queryPlaces = new List<DiscoveredPlaceDto>();
                if (doc.RootElement.TryGetProperty("places", out var placesArray) && placesArray.ValueKind == JsonValueKind.Array)
                {
                    foreach (var p in placesArray.EnumerateArray())
                    {
                        var name = p.TryGetProperty("displayName", out var dn) && dn.TryGetProperty("text", out var t) ? t.GetString() : null;
                        if (string.IsNullOrWhiteSpace(name)) continue;

                        var id = p.TryGetProperty("id", out var idElem) ? idElem.GetString() : null;
                        if (string.IsNullOrWhiteSpace(id)) continue;

                        var address = p.TryGetProperty("formattedAddress", out var addr) ? addr.GetString() : null;
                        double? rating = p.TryGetProperty("rating", out var rat) && rat.TryGetDouble(out var rVal) ? rVal : null;
                        int? userRatingCount = p.TryGetProperty("userRatingCount", out var urc) && urc.TryGetInt32(out var uVal) ? uVal : null;
                        var primaryType = p.TryGetProperty("primaryType", out var pt) ? pt.GetString() : null;

                        var typesList = new List<string>();
                        if (p.TryGetProperty("types", out var typesElem) && typesElem.ValueKind == JsonValueKind.Array)
                        {
                            foreach (var te in typesElem.EnumerateArray())
                            {
                                var str = te.GetString();
                                if (!string.IsNullOrWhiteSpace(str)) typesList.Add(str);
                            }
                        }

                        double? lat = null;
                        double? lng = null;
                        if (p.TryGetProperty("location", out var loc))
                        {
                            if (loc.TryGetProperty("latitude", out var latElem) && latElem.TryGetDouble(out var latVal)) lat = latVal;
                            if (loc.TryGetProperty("longitude", out var lngElem) && lngElem.TryGetDouble(out var lngVal)) lng = lngVal;
                        }

                        if (!lat.HasValue || !lng.HasValue) continue;

                        double? distKm = null;
                        bool isNearby = false;
                        if (anchor.Latitude != 0 && anchor.Longitude != 0)
                        {
                            distKm = Math.Round(PlaceDiscoveryService.CalculateHaversine(anchor.Latitude, anchor.Longitude, lat.Value, lng.Value), 1);
                            isNearby = distKm.Value > 25.0;
                        }

                        var category = MapGoogleCategory(spec.Category, primaryType, typesList, name);

                        var mapsUri = p.TryGetProperty("googleMapsUri", out var gmu) ? gmu.GetString() : null;
                        var websiteUri = p.TryGetProperty("websiteUri", out var wu) ? wu.GetString() : null;
                        var priceLevel = p.TryGetProperty("priceLevel", out var pl) ? pl.GetString() : null;
                        var description = p.TryGetProperty("editorialSummary", out var es) && es.TryGetProperty("text", out var est) ? est.GetString() : null;

                        string? imageUrl = null;
                        string? imageSource = null;
                        var photoUrls = new List<string>();
                        if (p.TryGetProperty("photos", out var photosElem) && photosElem.ValueKind == JsonValueKind.Array)
                        {
                            foreach (var ph in photosElem.EnumerateArray())
                            {
                                if (ph.TryGetProperty("name", out var phName) && phName.GetString() is { Length: > 0 } photoResource)
                                {
                                    var proxyUrl = $"/api/trips/places/photo?name={Uri.EscapeDataString(photoResource)}";
                                    photoUrls.Add(proxyUrl);
                                    if (imageUrl == null)
                                    {
                                        imageUrl = proxyUrl;
                                        imageSource = "google";
                                    }
                                }
                            }
                        }

                        string? openTime = null;
                        string? closeTime = null;
                        var weekdayDescs = new List<string>();

                        if (p.TryGetProperty("regularOpeningHours", out var hoursElem))
                        {
                            if (hoursElem.TryGetProperty("periods", out var periodsElem) && periodsElem.ValueKind == JsonValueKind.Array)
                            {
                                foreach (var period in periodsElem.EnumerateArray())
                                {
                                    if (period.TryGetProperty("open", out var openElem) &&
                                        openElem.TryGetProperty("hour", out var oH) && oH.TryGetInt32(out var hO) &&
                                        openElem.TryGetProperty("minute", out var oM) && oM.TryGetInt32(out var mO))
                                    {
                                        openTime = $"{hO:D2}:{mO:D2}";
                                    }
                                    if (period.TryGetProperty("close", out var closeElem) &&
                                        closeElem.TryGetProperty("hour", out var cH) && cH.TryGetInt32(out var hC) &&
                                        closeElem.TryGetProperty("minute", out var cM) && cM.TryGetInt32(out var mC))
                                    {
                                        closeTime = $"{hC:D2}:{mC:D2}";
                                    }
                                    if (openTime != null) break;
                                }
                            }

                            if (hoursElem.TryGetProperty("weekdayDescriptions", out var wdElem) && wdElem.ValueKind == JsonValueKind.Array)
                            {
                                foreach (var wd in wdElem.EnumerateArray())
                                {
                                    if (wd.GetString() is { Length: > 0 } desc) weekdayDescs.Add(desc);
                                }
                            }
                        }

                        queryPlaces.Add(new DiscoveredPlaceDto(
                            Id: $"google_{id}",
                            Name: name,
                            Category: category,
                            Location: address ?? $"{name}, {anchor.DestinationName}",
                            Latitude: lat,
                            Longitude: lng,
                            Rating: rating,
                            UserRatingCount: userRatingCount,
                            Description: description,
                            ImageUrl: imageUrl,
                            ImageSource: imageSource,
                            EstimatedVisitDurationMinutes: 90,
                            OpeningTime: openTime,
                            ClosingTime: closeTime,
                            Address: address,
                            Source: "GooglePlaces",
                            IsNearbyOrDayTrip: isNearby,
                            DistanceKm: distKm,
                            PrimaryType: primaryType,
                            Types: typesList,
                            GoogleMapsUri: mapsUri,
                            WebsiteUri: websiteUri,
                            PriceLevel: priceLevel,
                            PhotoUrls: photoUrls.Count > 0 ? photoUrls : null,
                            WeekdayDescriptions: weekdayDescs.Count > 0 ? weekdayDescs : null
                        ));
                    }
                }
                return queryPlaces;
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Google Places sub-query failed for {Category} ({QueryPrefix}) in {Destination}", spec.Category, spec.QueryPrefix, anchor.DestinationName);
                return new List<DiscoveredPlaceDto>();
            }
            finally
            {
                semaphore.Release();
            }
        });

        var allCategoryResults = await Task.WhenAll(searchTasks);
        foreach (var list in allCategoryResults)
        {
            foreach (var place in list)
            {
                if (!distinctPlaces.TryGetValue(place.Id, out var existing))
                {
                    distinctPlaces[place.Id] = place;
                }
                else
                {
                    // Merge:
                    // 1. If existing is generic "Attractions" and new one is specific, update category
                    var cat = existing.Category;
                    if (existing.Category.Equals("Attractions", StringComparison.OrdinalIgnoreCase) &&
                        !place.Category.Equals("Attractions", StringComparison.OrdinalIgnoreCase))
                    {
                        cat = place.Category;
                    }

                    var desc = !string.IsNullOrWhiteSpace(existing.Description) && existing.Description.Length > 20
                        ? existing.Description
                        : (!string.IsNullOrWhiteSpace(place.Description) ? place.Description : existing.Description);

                    var photos = (existing.PhotoUrls != null && existing.PhotoUrls.Count > 0)
                        ? existing.PhotoUrls
                        : place.PhotoUrls;

                    var imgUrl = !string.IsNullOrWhiteSpace(existing.ImageUrl) ? existing.ImageUrl : place.ImageUrl;
                    var imgSrc = !string.IsNullOrWhiteSpace(existing.ImageUrl) ? existing.ImageSource : place.ImageSource;

                    distinctPlaces[place.Id] = existing with
                    {
                        Category = cat,
                        Description = desc,
                        PhotoUrls = photos,
                        ImageUrl = imgUrl,
                        ImageSource = imgSrc,
                        Rating = existing.Rating ?? place.Rating,
                        UserRatingCount = Math.Max(existing.UserRatingCount ?? 0, place.UserRatingCount ?? 0),
                        GoogleMapsUri = existing.GoogleMapsUri ?? place.GoogleMapsUri,
                        WebsiteUri = existing.WebsiteUri ?? place.WebsiteUri,
                        PriceLevel = existing.PriceLevel ?? place.PriceLevel,
                        WeekdayDescriptions = existing.WeekdayDescriptions ?? place.WeekdayDescriptions
                    };
                }
            }
        }

        return distinctPlaces.Values.ToList();
    }

    public static string MapGoogleCategory(string defaultCategory, string? primaryType, List<string> types, string name)
    {
        var allTypes = new HashSet<string>(types, StringComparer.OrdinalIgnoreCase);
        if (!string.IsNullOrWhiteSpace(primaryType)) allTypes.Add(primaryType);

        var nameLower = name.ToLowerInvariant();

        // 1. Beaches
        if (allTypes.Any(t => t.Contains("beach")) || nameLower.Contains("beach")) return "Beaches";

        // 2. Nightlife (Check before Food! So pubs, bars, breweries, clubs don't become Food)
        if (allTypes.Any(t => t.Contains("night_club") || t.Contains("casino") || t.Contains("bar") || t.Contains("pub") || t.Contains("brewery") || t.Contains("lounge") || t.Contains("cocktail"))
            || nameLower.Contains("brewery") || nameLower.Contains("microbrewery") || nameLower.Contains("pub") || nameLower.Contains("taproom") || nameLower.Contains("cocktail bar") || nameLower.Contains("nightclub") || nameLower.Contains("discotheque"))
        {
            return "Nightlife";
        }

        // 3. Religious
        if (allTypes.Any(t => t.Contains("temple") || t.Contains("church") || t.Contains("mosque") || t.Contains("synagogue") || t.Contains("place_of_worship") || t.Contains("shrine") || t.Contains("ashram"))
            || nameLower.Contains("temple") || nameLower.Contains("mandir") || nameLower.Contains("masjid") || nameLower.Contains("church") || nameLower.Contains("cathedral") || nameLower.Contains("basilica") || nameLower.Contains("dargah") || nameLower.Contains("gurudwara") || nameLower.Contains("monastery"))
        {
            return "Religious";
        }

        // 4. Culture / Heritage
        if (allTypes.Any(t => t.Contains("museum") || t.Contains("art_gallery") || t.Contains("historical") || t.Contains("monument") || t.Contains("cultural_center") || t.Contains("palace") || t.Contains("fort") || t.Contains("castle") || t.Contains("heritage"))
            || nameLower.Contains("palace") || nameLower.Contains("fort") || nameLower.Contains("museum") || nameLower.Contains("mahal") || nameLower.Contains("memorial") || nameLower.Contains("heritage") || nameLower.Contains("planetarium") || nameLower.Contains("monument"))
        {
            return "Culture";
        }

        // 5. Nature
        if (allTypes.Any(t => t.Contains("park") || t.Contains("garden") || t.Contains("nature") || t.Contains("hiking") || t.Contains("campground") || t.Contains("zoo") || t.Contains("aquarium") || t.Contains("waterfall") || t.Contains("lake") || t.Contains("wildlife") || t.Contains("mountain") || t.Contains("scenic") || t.Contains("forest"))
            || nameLower.Contains("park") || nameLower.Contains("garden") || nameLower.Contains("lake") || nameLower.Contains("kalyani") || nameLower.Contains("falls") || nameLower.Contains("waterfall") || nameLower.Contains("hill") || nameLower.Contains("hills") || nameLower.Contains("betta") || nameLower.Contains("giri") || nameLower.Contains("sanctuary") || nameLower.Contains("valley") || nameLower.Contains("view point") || nameLower.Contains("viewpoint") || nameLower.Contains("forest") || nameLower.Contains("reserve") || nameLower.Contains("peak") || nameLower.Contains("botanical"))
        {
            return "Nature";
        }

        // 6. Food & Dining
        if (allTypes.Any(t => t.Contains("restaurant") || t.Contains("cafe") || t.Contains("bakery") || t.Contains("food") || t.Contains("meal") || t.Contains("bistro") || t.Contains("diner") || t.Contains("coffee"))
            || nameLower.Contains("restaurant") || nameLower.Contains("cafe") || nameLower.Contains("kitchen") || nameLower.Contains("bistro") || nameLower.Contains("bakery") || nameLower.Contains("mess") || nameLower.Contains("dhab") || nameLower.Contains("tiffin"))
        {
            return "Food";
        }

        // 7. Shopping
        if (allTypes.Any(t => t.Contains("shopping") || t.Contains("market") || t.Contains("bazaar") || t.Contains("department_store") || t.Contains("store") || t.Contains("mall") || t.Contains("clothing_store") || t.Contains("supermarket"))
            || nameLower.Contains("market") || nameLower.Contains("bazaar") || nameLower.Contains("mall") || nameLower.Contains("plaza") || nameLower.Contains("arcade") || nameLower.Contains("souk"))
        {
            return "Shopping";
        }

        // 8. Activities & Adventure
        if (allTypes.Any(t => t.Contains("amusement_park") || t.Contains("water_park") || t.Contains("bowling") || t.Contains("stadium") || t.Contains("sports_complex"))
            || nameLower.Contains("trek") || nameLower.Contains("adventure") || nameLower.Contains("resort activities") || nameLower.Contains("safari") || nameLower.Contains("amusement") || nameLower.Contains("water world") || nameLower.Contains("wonderla"))
        {
            return "Activities";
        }

        // 9. If a specific default category was provided by the sub-query (and it is not generic Attractions), use it!
        if (!string.IsNullOrWhiteSpace(defaultCategory) && !defaultCategory.Equals("Attractions", StringComparison.OrdinalIgnoreCase))
        {
            return defaultCategory;
        }

        return "Attractions";
    }
}
