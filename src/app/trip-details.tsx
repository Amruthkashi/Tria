import React, { useMemo, useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Modal,
  Pressable,
  ScrollView,
  Platform,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { useThemeStore } from '@/stores/themeStore';
import { useSemiAiStore } from '@/stores/semiAiStore';
import { verifyFlight } from '@/services/aviationstackService';
import { lookupFlightByPNR } from '@/services/flightPnrService';
import {
  searchHotelsAutocomplete as searchHotelsGeoapify,
  HotelAutocompleteItem,
  searchCitiesAutocomplete as searchCitiesGeoapify,
  CityAutocompleteItem,
} from '@/services/geoapifyService';
import {
  searchDestinationsAutocomplete,
  searchHotelsAutocomplete as searchHotelsBackend,
} from '@/services/tripApi';
import { toLocalDateString, parseOptionalDate } from '@/services/dateUtils';

/*
=============================================================
MOCK PNR DATA
=============================================================
*/

const MOCK_PNR_DATA = [
  {
    pnr: 'LHR001',
    passenger_name: 'Arjun Sharma',
    flight_type: 'Connecting - International',
    airline: 'Air India',
    flight_number: 'AI111, BA207',
    from: 'Mumbai (BOM)',
    to: 'London (LHR)',
    via: 'Delhi (DEL)',
    departure: '2026-07-01 08:00',
    arrival: '2026-07-01 20:30',
    duration: '12h 30m (incl. layover)',
    layover_duration: '2h at Delhi',
    seat: '14A',
    class: 'Economy',
    status: 'Confirmed',
    meal_preference: 'Veg',
    baggage_allowance: '30 kg',
    passport_required: true,
    stay_duration: '4 days in London',

    itinerary: [
      {
        leg: 1,
        flight: 'AI111',
        from: 'Mumbai',
        to: 'Delhi',
        dep: '08:00',
        arr: '10:15',
        date: '2026-07-01',
      },
      {
        leg: 2,
        flight: 'BA207',
        from: 'Delhi',
        to: 'London',
        dep: '12:15',
        arr: '17:30',
        date: '2026-07-01',
      },
    ],
  },
];

/*
=============================================================
HELPER FUNCTIONS
=============================================================
*/

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEK_DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const pad = (num: number) => String(num).padStart(2, '0');

const formatDate = (date: Date | null) => {
  if (!date) return '';
  return `${pad(date.getDate())} ${MONTHS[date.getMonth()].slice(0, 3)}`;
};

const formatFullDate = (date: Date | null) => {
  if (!date) return '';
  return `${pad(date.getDate())} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
};

const sameDay = (a: Date | null, b: Date | null) => {
  if (!a || !b) return false;
  return (
    a.getDate() === b.getDate() &&
    a.getMonth() === b.getMonth() &&
    a.getFullYear() === b.getFullYear()
  );
};

const dateOnly = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate());

const getDaysBetween = (start: Date | null, end: Date | null) => {
  if (!start || !end) return null;
  const startDate = dateOnly(start);
  const endDate = dateOnly(end);
  const difference =
    Math.round((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  return difference > 0 ? difference : 1;
};

/*
=============================================================
MAIN SCREEN
=============================================================
*/

const POPULAR_DESTINATIONS = [
  { city: 'Chennai', country: 'India', formatted: 'Chennai, Tamil Nadu, India' },
  { city: 'Mumbai', country: 'India', formatted: 'Mumbai, Maharashtra, India' },
  { city: 'Goa', country: 'India', formatted: 'Goa, India' },
  { city: 'Delhi', country: 'India', formatted: 'New Delhi, India' },
  { city: 'Bengaluru', country: 'India', formatted: 'Bengaluru, Karnataka, India' },
  { city: 'Jaipur', country: 'India', formatted: 'Jaipur, Rajasthan, India' },
  { city: 'Kochi', country: 'India', formatted: 'Kochi, Kerala, India' },
  { city: 'Hyderabad', country: 'India', formatted: 'Hyderabad, Telangana, India' },
  { city: 'Kolkata', country: 'India', formatted: 'Kolkata, West Bengal, India' },
  { city: 'Tokyo', country: 'Japan', formatted: 'Tokyo, Japan' },
  { city: 'Dubai', country: 'United Arab Emirates', formatted: 'Dubai, UAE' },
  { city: 'Paris', country: 'France', formatted: 'Paris, France' },
  { city: 'London', country: 'United Kingdom', formatted: 'London, UK' },
  { city: 'Bali', country: 'Indonesia', formatted: 'Bali, Indonesia' },
  { city: 'Singapore', country: 'Singapore', formatted: 'Singapore' },
  { city: 'New York', country: 'United States', formatted: 'New York, NY, USA' },
  { city: 'Bangkok', country: 'Thailand', formatted: 'Bangkok, Thailand' },
];

export const BUDGET_OPTIONS = [
  { id: 'Budget', label: 'Budget', icon: '💰', desc: 'Hostels, local transit, budget eats' },
  { id: 'Comfort', label: 'Comfort', icon: '💳', desc: 'Boutique stays, cabs, popular cafes' },
  { id: 'Luxury', label: 'Luxury', icon: '✨', desc: '5-star resorts, fine dining, private tours' },
];

export default function TripDetailsScreen() {
  const isDark = useThemeStore((s) => s.isDark);
  const params = useLocalSearchParams<{
    mode?: string;
    startDate?: string;
    endDate?: string;
    destination?: string;
    budget?: string;
  }>();
  const isSemiAi = params.mode === 'semi-ai';

  const storeTripContext = useSemiAiStore((s) => s.tripContext);
  const selectedPlaces = useSemiAiStore((s) => s.selectedPlaces);
  const selectedPlacesDestination = useSemiAiStore((s) => s.selectedPlacesDestination);

  // Trip details
  const [destination, setDestination] = useState(
    params.destination || storeTripContext?.destination || ''
  );
  const previousConfirmedDestRef = useRef<string>(
    params.destination || storeTripContext?.destination || ''
  );
  const [destinationSuggestions, setDestinationSuggestions] = useState<CityAutocompleteItem[]>([]);
  const [loadingDestinations, setLoadingDestinations] = useState(false);
  const [showDestinationSuggestions, setShowDestinationSuggestions] = useState(false);
  const [startDate, setStartDate] = useState<Date | null>(() => parseOptionalDate(params.startDate));
  const [endDate, setEndDate] = useState<Date | null>(() => parseOptionalDate(params.endDate));
  const [budget, setBudget] = useState<string>(params.budget || storeTripContext?.budget || '');

  const requestDestinationChange = (
    newDest: string,
    onConfirmed: () => void,
    onCancelled?: () => void
  ) => {
    const currentDest = (
      selectedPlacesDestination ||
      previousConfirmedDestRef.current ||
      destination
    ).trim();
    const hasExistingPlaces = isSemiAi && selectedPlaces.length > 0;
    const isDifferent =
      currentDest.length > 0 &&
      newDest.trim().toLowerCase() !== currentDest.toLowerCase();

    if (hasExistingPlaces && isDifferent) {
      Alert.alert(
        'Change Destination?',
        `You have ${selectedPlaces.length} places selected for ${currentDest}. Changing destination will remove these selections.`,
        [
          {
            text: `Keep ${currentDest} / Cancel`,
            style: 'cancel',
            onPress: () => {
              onCancelled?.();
            },
          },
          {
            text: 'Change Destination',
            style: 'destructive',
            onPress: () => {
              useSemiAiStore.getState().clearSelectedPlaces();
              previousConfirmedDestRef.current = newDest;
              onConfirmed();
            },
          },
        ]
      );
      return;
    }

    if (newDest.trim().length > 0) {
      previousConfirmedDestRef.current = newDest;
    }
    onConfirmed();
  };

  const executeDestinationSearch = async (value: string) => {
    const q = value.trim().toLowerCase();

    if (q.length >= 2) {
      setShowDestinationSuggestions(true);
      // 1. Instant local matching (0ms)
      const localMatches: CityAutocompleteItem[] = POPULAR_DESTINATIONS.filter(
        (d) => d.city.toLowerCase().includes(q) || d.formatted.toLowerCase().includes(q)
      ).map((d, idx) => ({
        id: `pop-${idx}`,
        city: d.city,
        country: d.country,
        formatted: d.formatted,
      }));
      setDestinationSuggestions(localMatches);

      // 2. Fetch live Google Places (New) destination autocomplete via backend (with Geoapify fallback)
      setLoadingDestinations(true);
      try {
        let liveCities = await searchDestinationsAutocomplete(value);
        if (!liveCities || liveCities.length === 0) {
          liveCities = await searchCitiesGeoapify(value);
        }
        const combined = [...localMatches];
        for (const c of liveCities) {
          if (!combined.some((item) => item.city.toLowerCase() === c.city.toLowerCase())) {
            combined.push({
              id: c.id,
              city: c.city,
              country: c.country,
              formatted: c.formatted,
            });
          }
        }
        setDestinationSuggestions(combined);
      } catch (err) {
        console.log('Error fetching destination suggestions:', err);
      } finally {
        setLoadingDestinations(false);
      }
    } else {
      setShowDestinationSuggestions(false);
      setDestinationSuggestions([]);
    }
  };

  const handleDestinationChange = (value: string) => {
    const currentDest = (
      selectedPlacesDestination ||
      previousConfirmedDestRef.current ||
      ''
    ).trim();
    const hasExistingPlaces = isSemiAi && selectedPlaces.length > 0;

    if (hasExistingPlaces && currentDest.length > 0 && value.trim().toLowerCase() !== currentDest.toLowerCase()) {
      requestDestinationChange(
        value,
        () => {
          setDestination(value);
          executeDestinationSearch(value);
        },
        () => {
          setDestination(currentDest);
        }
      );
      return;
    }

    setDestination(value);
    executeDestinationSearch(value);
  };

  const selectDestinationSuggestion = (item: CityAutocompleteItem) => {
    requestDestinationChange(
      item.city,
      () => {
        setDestination(item.city);
        setShowDestinationSuggestions(false);
        setDestinationSuggestions([]);
      },
      () => {
        setShowDestinationSuggestions(false);
        setDestinationSuggestions([]);
      }
    );
  };

  // Calendar modal
  const [calendarVisible, setCalendarVisible] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => {
    const base = parseOptionalDate(params.startDate) || new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });
  const [calendarSelection, setCalendarSelection] = useState<'start' | 'end'>('start');

  // Booking selections
  const [selectedBookings, setSelectedBookings] = useState<{ [key: string]: boolean }>(() => {
    const b = storeTripContext?.bookingDetails;
    if (b) {
      const f = Boolean(b.flight?.airline || b.flight?.flightNumber || b.flight?.pnr);
      const h = Boolean(b.hotel?.hotelName || b.hotel?.location);
      const t = Boolean(b.transport?.carRental || b.transport?.rentalCompany || b.transport?.pickupLocation);
      const ny = Boolean(b.nothingYet);
      if (f || h || t || ny) {
        return {
          Flights: f,
          Hotel: h,
          Transport: t,
          'Nothing yet': ny,
        };
      }
    }
    return {
      Flights: false,
      Hotel: false,
      Transport: false,
      'Nothing yet': false,
    };
  });

  const [bookingModalVisible, setBookingModalVisible] = useState(false);
  const [activeBooking, setActiveBooking] = useState<string | null>(null);

  // Flight PNR state
  const [pnr, setPnr] = useState('');
  const [pnrImporting, setPnrImporting] = useState(false);
  const [pnrImported, setPnrImported] = useState(false);
  const [pnrError, setPnrError] = useState('');
  const pnrDebounceRef = useRef<any>(null);

  // Geoapify Hotel Autocomplete state
  const [hotelSuggestions, setHotelSuggestions] = useState<HotelAutocompleteItem[]>([]);
  const [loadingHotels, setLoadingHotels] = useState(false);

  // Booking details state
  const [bookingDetails, setBookingDetails] = useState<any>({
    flight: {
      pnr: '',
      passengerName: '',
      flightType: '',
      airline: '',
      flightNumber: '',
      from: '',
      to: '',
      via: '',
      departure: '',
      arrival: '',
      duration: '',
      layoverDuration: '',
      seat: '',
      class: '',
      status: '',
      mealPreference: '',
      baggageAllowance: '',
      passportRequired: false,
      stayDuration: '',
      itinerary: [],
      returnFlight: null,
    },
    hotel: {
      hotelName: '',
      location: '',
      checkIn: '',
      checkOut: '',
    },
    transport: {
      type: '',
      pickup: '',
      dropoff: '',
      details: '',
    },
  });

  const numberOfDays = useMemo(() => {
    return getDaysBetween(startDate, endDate);
  }, [startDate, endDate]);

  /*
   * ---------------------------------------------------------
   * CALENDAR LOGIC
   * ---------------------------------------------------------
   */

  const getCalendarDays = () => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const previousMonthDays = new Date(year, month, 0).getDate();
    const totalCells = Math.ceil((firstDay + daysInMonth) / 7) * 7;
    const days = [];

    for (let i = 0; i < totalCells; i++) {
      const dayNumber = i - firstDay + 1;
      let date: Date;
      let currentMonth = true;

      if (dayNumber <= 0) {
        date = new Date(year, month - 1, previousMonthDays + dayNumber);
        currentMonth = false;
      } else if (dayNumber > daysInMonth) {
        date = new Date(year, month + 1, dayNumber - daysInMonth);
        currentMonth = false;
      } else {
        date = new Date(year, month, dayNumber);
      }

      days.push({ date, currentMonth });
    }

    return days;
  };

  const calendarDays = getCalendarDays();

  const goToPreviousMonth = () => {
    setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1));
  };

  const goToNextMonth = () => {
    setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1));
  };

  const openCalendar = () => {
    setCalendarSelection('start');
    setCalendarMonth(new Date((startDate || new Date()).getFullYear(), (startDate || new Date()).getMonth(), 1));
    setCalendarVisible(true);
  };

  const handleCalendarDatePress = (date: Date) => {
    if (calendarSelection === 'start') {
      setStartDate(date);
      if (endDate && dateOnly(endDate) < dateOnly(date)) {
        setEndDate(null);
      }
      setCalendarSelection('end');
      return;
    }

    if (startDate && dateOnly(date) < dateOnly(startDate)) {
      setStartDate(date);
      setEndDate(null);
      setCalendarSelection('end');
      return;
    }

    setEndDate(date);
    setTimeout(() => {
      setCalendarVisible(false);
    }, 200);
  };

  /*
   * ---------------------------------------------------------
   * PNR IMPORT
   * ---------------------------------------------------------
   */

  const importPNR = async (value: string) => {
    const enteredPNR = value.trim().toUpperCase();
    setPnr(value);
    setPnrError('');
    setPnrImported(false);

    if (!enteredPNR) return;

    setPnrImporting(true);

    try {
      // 1. Query MockAPI Flights endpoint (supports LHR011, LHR001-016, HYD, DEL, etc.)
      const pnrFlight = await lookupFlightByPNR(enteredPNR);
      if (pnrFlight) {
        // Auto-fill destination from flight
        if (pnrFlight.destinationCity) {
          setDestination(pnrFlight.destinationCity);
        }

        // Auto-fill dates & duration
        if (pnrFlight.departureDate) {
          const start = new Date(pnrFlight.departureDate);
          if (!isNaN(start.getTime())) {
            setStartDate(start);
            if (pnrFlight.stayDays > 0 && !pnrFlight.returnFlight?.departureDate) {
              const autoEnd = new Date(start);
              autoEnd.setDate(start.getDate() + pnrFlight.stayDays - 1);
              setEndDate(autoEnd);
            }
          }
        }
        if (pnrFlight.returnFlight?.departureDate) {
          const end = new Date(pnrFlight.returnFlight.departureDate);
          if (!isNaN(end.getTime())) {
            setEndDate(end);
          }
        }

        // Populate booking details with full outbound & return legs
        setBookingDetails((prev: any) => ({
          ...prev,
          flight: {
            pnr: pnrFlight.pnr,
            passengerName: pnrFlight.passengerName,
            flightType: pnrFlight.flightType,
            airline: pnrFlight.airline,
            flightNumber: pnrFlight.flightNumber,
            from: pnrFlight.from,
            to: pnrFlight.to,
            via: pnrFlight.via,
            departure: pnrFlight.departure,
            arrival: pnrFlight.arrival,
            departureTime: pnrFlight.departureTime,
            arrivalTime: pnrFlight.arrivalTime,
            duration: pnrFlight.duration,
            layoverDuration: pnrFlight.layoverDuration,
            seat: pnrFlight.seat,
            class: pnrFlight.class,
            status: pnrFlight.status,
            mealPreference: pnrFlight.mealPreference,
            baggageAllowance: pnrFlight.baggageAllowance,
            passportRequired: pnrFlight.passportRequired,
            stayDuration: pnrFlight.stayDuration,
            itinerary: pnrFlight.itinerary,
            returnFlight: pnrFlight.returnFlight,
          },
        }));

        setSelectedBookings((previous) => ({
          ...previous,
          Flights: true,
          'Nothing yet': false,
        }));
        setPnrImported(true);
        return;
      }

      // 2. Check local mock for instant matching on legacy demo PNRs
      const mockResult = MOCK_PNR_DATA.find((item) => item.pnr.toUpperCase() === enteredPNR);
      if (mockResult) {
        populateFlightFromPNR(mockResult);
        setPnrImported(true);
        return;
      }

      // 3. Query live AviationStack Live Flight API with auto-fallback
      const liveFlight = await verifyFlight(enteredPNR);
      if (liveFlight && liveFlight.verified) {
        setBookingDetails((prev: any) => ({
          ...prev,
          flight: {
            ...prev.flight,
            pnr: enteredPNR,
            airline: liveFlight.airlineName,
            flightNumber: liveFlight.flightNumber,
            from: `${liveFlight.departureAirport} (${liveFlight.departureIata})`,
            to: `${liveFlight.arrivalAirport} (${liveFlight.arrivalIata})`,
            departure: `${liveFlight.departureDate} ${liveFlight.departureTime}`,
            arrival: `${liveFlight.arrivalDate} ${liveFlight.arrivalTime}`,
            duration: liveFlight.duration || '2h 30m',
            status: liveFlight.flightStatus,
          },
        }));
        setPnrImported(true);
        return;
      }

      // If no result found across all services:
      setPnrError(`No flight details found for PNR "${enteredPNR}". Try LHR011 or LHR001.`);
    } catch (err) {
      console.log('Error verifying flight with PNR API:', err);
      setPnrError(`Error connecting to Flight API. Please try again.`);
    } finally {
      setPnrImporting(false);
    }
  };

  const handleHotelSearchChange = async (value: string) => {
    updateBookingField('hotel', 'hotelName', value);
    if (value.trim().length >= 2) {
      setLoadingHotels(true);
      try {
        const dest = (destination || '').trim();
        const backendHotels = await searchHotelsBackend(value, dest);
        if (backendHotels && backendHotels.length > 0) {
          setHotelSuggestions(
            backendHotels.map((r) => ({
              id: r.id,
              name: r.name,
              address: r.address,
              city: r.city || '',
              country: r.country || '',
              lat: r.latitude ?? undefined,
              lon: r.longitude ?? undefined,
            }))
          );
        } else {
          const fallbackResults = await searchHotelsGeoapify(value);
          setHotelSuggestions(fallbackResults);
        }
      } catch {
        setHotelSuggestions([]);
      } finally {
        setLoadingHotels(false);
      }
    } else {
      setHotelSuggestions([]);
    }
  };

  const selectHotelSuggestion = (item: HotelAutocompleteItem) => {
    updateBookingField('hotel', 'hotelName', item.name);
    updateBookingField('hotel', 'location', item.address);
    setHotelSuggestions([]);
  };

  const populateFlightFromPNR = (data: any) => {
    const returnFlight = data.return_flight || data.return || data.returnFlight || null;

    const importedFlight = {
      pnr: data.pnr || '',
      passengerName: data.passenger_name || '',
      flightType: data.flight_type || '',
      airline: data.airline || '',
      flightNumber: data.flight_number || '',
      from: data.from || '',
      to: data.to || '',
      via: data.via || '',
      departure: data.departure || '',
      arrival: data.arrival || '',
      duration: data.duration || '',
      layoverDuration: data.layover_duration || '',
      seat: data.seat || '',
      class: data.class || '',
      status: data.status || '',
      mealPreference: data.meal_preference || '',
      baggageAllowance: data.baggage_allowance || '',
      passportRequired: Boolean(data.passport_required),
      stayDuration: data.stay_duration || '',
      itinerary: Array.isArray(data.itinerary) ? data.itinerary : [],
      returnFlight: returnFlight ? normalizeReturnFlight(returnFlight) : null,
    };

    setBookingDetails((previous: any) => ({
      ...previous,
      flight: importedFlight,
    }));

    setSelectedBookings((previous) => ({
      ...previous,
      Flights: true,
      'Nothing yet': false,
    }));
  };

  const normalizeReturnFlight = (data: any) => {
    return {
      airline: data.airline || '',
      flightNumber: data.flight_number || data.flightNumber || data.flight || '',
      from: data.from || '',
      to: data.to || '',
      via: data.via || '',
      departure: data.departure || data.dep || '',
      arrival: data.arrival || data.arr || '',
      duration: data.duration || '',
      layoverDuration: data.layover_duration || data.layoverDuration || '',
      seat: data.seat || '',
      class: data.class || '',
      status: data.status || '',
      itinerary: Array.isArray(data.itinerary) ? data.itinerary : [],
    };
  };

  const handlePNRChange = (value: string) => {
    const uppercaseValue = value.toUpperCase();
    setPnr(uppercaseValue);
    setPnrError('');
    setPnrImported(false);

    if (pnrDebounceRef.current) {
      clearTimeout(pnrDebounceRef.current);
    }

    const trimmed = uppercaseValue.trim();
    if (trimmed.length >= 5) {
      pnrDebounceRef.current = setTimeout(() => {
        importPNR(trimmed);
      }, 700);
    }
  };

  /*
   * ---------------------------------------------------------
   * BOOKING MODAL ACTIONS
   * ---------------------------------------------------------
   */

  const openBooking = (bookingType: string) => {
    if (bookingType === 'Nothing yet') {
      setSelectedBookings({
        Flights: false,
        Hotel: false,
        Transport: false,
        'Nothing yet': true,
      });
      setBookingDetails((previous: any) => ({
        ...previous,
        nothingYet: true,
      }));
      return;
    }

    setSelectedBookings((previous) => ({
      ...previous,
      'Nothing yet': false,
      [bookingType]: true,
    }));
    setBookingDetails((previous: any) => ({
      ...previous,
      nothingYet: false,
    }));

    setActiveBooking(bookingType);
    setBookingModalVisible(true);
  };

  const closeBookingModal = () => {
    setBookingModalVisible(false);
    setActiveBooking(null);
  };

  const updateBookingField = (category: string, field: string, value: any) => {
    setBookingDetails((previous: any) => ({
      ...previous,
      [category]: {
        ...previous[category],
        [field]: value,
      },
    }));
  };

  const proceedNavigation = (chosenDestination: string) => {
    const formattedStartDate = toLocalDateString(startDate!);
    const formattedEndDate = toLocalDateString(endDate!);
    const daysCount = numberOfDays || 1;

    if (isSemiAi) {
      useSemiAiStore.getState().setTripContext({
        tripName: `${chosenDestination} Vacation`,
        destination: chosenDestination,
        startDate: formattedStartDate,
        endDate: formattedEndDate,
        numberOfDays: daysCount,
        budget: budget,
        bookingDetails,
      });

      router.push({
        pathname: '/semi-ai-pick-places',
        params: {
          tripName: `${chosenDestination} Vacation`,
          destination: chosenDestination,
          startDate: formattedStartDate,
          endDate: formattedEndDate,
          numberOfDays: String(daysCount),
          budget: budget,
          bookingDetails: JSON.stringify(bookingDetails),
        },
      } as any);
      return;
    }

    // Manual Mode continues to /day-by-day
    router.push({
      pathname: '/day-by-day',
      params: {
        tripName: `${chosenDestination} Vacation`,
        destination: chosenDestination,
        startDate: formattedStartDate,
        endDate: formattedEndDate,
        numberOfDays: String(daysCount),
        budget: budget,
        bookingDetails: JSON.stringify(bookingDetails),
        mode: 'manual',
      },
    } as any);
  };

  const handleContinue = () => {
    const trimmedDest = destination.trim();
    if (!trimmedDest) {
      Alert.alert(
        'Destination Required',
        'Please enter or select a destination for your trip.',
        [{ text: 'OK' }]
      );
      return;
    }

    if (!startDate || !endDate) {
      Alert.alert(
        'Select Travel Dates',
        'Please select your trip start and end dates from the calendar to continue.',
        [{ text: 'Choose Dates', onPress: openCalendar }]
      );
      return;
    }

    if (!budget) {
      Alert.alert(
        'Select Budget',
        'Please select your budget level (Budget, Comfort, or Luxury) to continue.',
        [{ text: 'OK' }]
      );
      return;
    }

    const hasBookingChoice = Object.values(selectedBookings).some(Boolean);
    if (!hasBookingChoice) {
      Alert.alert(
        'Booking Status Required',
        'Please tell us if you have already booked anything, or select "Nothing yet".',
        [{ text: 'OK' }]
      );
      return;
    }

    const currentDest = (
      selectedPlacesDestination ||
      previousConfirmedDestRef.current ||
      ''
    ).trim();
    const hasExistingPlaces = isSemiAi && selectedPlaces.length > 0;
    if (hasExistingPlaces && currentDest.length > 0 && trimmedDest.toLowerCase() !== currentDest.toLowerCase()) {
      requestDestinationChange(
        trimmedDest,
        () => {
          proceedNavigation(trimmedDest);
        },
        () => {
          setDestination(currentDest);
        }
      );
      return;
    }

    proceedNavigation(trimmedDest);
  };

  const getBookingSummary = (type: string) => {
    if (type === 'Flights') {
      const data = bookingDetails.flight;
      if (data.airline || data.flightNumber) {
        return `${data.airline || 'Flight'}${data.flightNumber ? ` • ${data.flightNumber}` : ''}`;
      }
      return 'Add flight details';
    }

    if (type === 'Hotel') {
      const data = bookingDetails.hotel;
      return data.hotelName ? data.hotelName : 'Add hotel details';
    }

    if (type === 'Transport') {
      const data = bookingDetails.transport;
      return data.type ? data.type : 'Add transport details';
    }

    return '';
  };

  const bgColor = isDark ? '#0D1120' : '#FBFAF8';
  const cardBg = isDark ? 'rgba(18, 25, 42, 0.92)' : '#FFFFFF';
  const cardBorder = isDark ? 'rgba(255, 255, 255, 0.08)' : '#E9E8E5';
  const textPrimary = isDark ? '#D8DDED' : '#20262B';
  const textSec = isDark ? '#8792A8' : '#8A9299';
  const accentColor = '#1d4c7d';

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bgColor }]} edges={['top', 'bottom']}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* TOP HEADER */}
        <View style={styles.topHeader}>
          <TouchableOpacity
            style={[styles.backButton, { backgroundColor: cardBg, borderColor: cardBorder }]}
            onPress={() => router.back()}
          >
            <Ionicons name="chevron-back" size={20} color={textPrimary} />
          </TouchableOpacity>

          <View style={styles.stepBadge}>
            <Text style={[styles.stepText, { color: isDark ? '#7AA0C4' : '#1d4c7d' }]}>
              {isSemiAi ? 'SEMI-AI BUILDER • STEP 1' : 'MANUAL BUILDER • STEP 1'}
            </Text>
          </View>
        </View>

        {/* TITLE */}
        <View style={styles.titleContainer}>
          <Text style={[styles.title, { color: textPrimary }]}>Let's plan your trip ✈️</Text>
          <Text style={[styles.subtitle, { color: textSec }]}>
            Tell us a few details so we can build the right plan for your group.
          </Text>
        </View>

        {/* DESTINATION */}
        <Text style={[styles.sectionLabel, { color: isDark ? '#A5B4FC' : '#535C64' }]}>WHERE ARE YOU GOING?</Text>
        <View style={[styles.inputContainer, { backgroundColor: cardBg, borderColor: cardBorder }]}>
          <Ionicons name="location-outline" size={18} color={accentColor} />
          <TextInput
            value={destination}
            onChangeText={handleDestinationChange}
            onFocus={() => {
              if (destination.trim().length >= 2) setShowDestinationSuggestions(true);
            }}
            style={[styles.input, { color: textPrimary }]}
            placeholder="e.g. Chennai, Goa, Delhi, Tokyo"
            placeholderTextColor={isDark ? '#64748B' : '#A5AAB0'}
          />
          {destination.length > 0 && (
            <TouchableOpacity
              onPress={() => {
                requestDestinationChange(
                  '',
                  () => {
                    setDestination('');
                    setShowDestinationSuggestions(false);
                    setDestinationSuggestions([]);
                  },
                  () => {}
                );
              }}
              hitSlop={8}
            >
              <Ionicons name="close-circle" size={16} color={isDark ? '#64748B' : '#94A3B8'} />
            </TouchableOpacity>
          )}
        </View>

        {/* DESTINATION AUTOCOMPLETE SUGGESTIONS */}
        {showDestinationSuggestions && destinationSuggestions.length > 0 && (
          <View
            style={{
              backgroundColor: cardBg,
              borderColor: cardBorder,
              borderWidth: 1,
              borderRadius: 14,
              marginTop: -6,
              marginBottom: 12,
              maxHeight: 220,
              overflow: 'hidden',
              elevation: 4,
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: isDark ? 0.3 : 0.08,
              shadowRadius: 8,
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderBottomWidth: StyleSheet.hairlineWidth,
                borderBottomColor: cardBorder,
              }}
            >
              <Text style={{ fontSize: 11, fontWeight: '700', color: isDark ? '#93C5FD' : '#1d4c7d', letterSpacing: 0.5 }}>
                SUGGESTED DESTINATIONS
              </Text>
              <TouchableOpacity onPress={() => setShowDestinationSuggestions(false)}>
                <Text style={{ fontSize: 11, color: isDark ? '#64748B' : '#94A3B8' }}>Dismiss</Text>
              </TouchableOpacity>
            </View>

            <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled">
              {destinationSuggestions.map((item, idx) => (
                <TouchableOpacity
                  key={item.id || idx}
                  onPress={() => selectDestinationSuggestion(item)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    paddingHorizontal: 14,
                    paddingVertical: 11,
                    borderBottomWidth:
                      idx === destinationSuggestions.length - 1 ? 0 : StyleSheet.hairlineWidth,
                    borderBottomColor: cardBorder,
                  }}
                  activeOpacity={0.7}
                >
                  <View
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 16,
                      backgroundColor: isDark ? 'rgba(29, 76, 125, 0.2)' : '#EAF2FB',
                      justifyContent: 'center',
                      alignItems: 'center',
                      marginRight: 10,
                    }}
                  >
                    <Ionicons name="location" size={16} color={accentColor} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: textPrimary }}>
                      {item.city}
                    </Text>
                    <Text style={{ fontSize: 11, color: textSec, marginTop: 1 }} numberOfLines={1}>
                      {item.formatted}
                    </Text>
                  </View>
                  <Ionicons name="arrow-forward" size={14} color={isDark ? '#64748B' : '#CBD5E1'} />
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* DATE + DAYS */}
        <View style={styles.twoColumnRow}>
          <View style={styles.column}>
            <Text style={[styles.sectionLabel, { color: isDark ? '#A5B4FC' : '#535C64' }]}>WHEN?</Text>
            <TouchableOpacity
              style={[styles.inputContainer, { backgroundColor: cardBg, borderColor: cardBorder }]}
              onPress={openCalendar}
              activeOpacity={0.8}
            >
              <Ionicons name="calendar-outline" size={17} color={accentColor} />
              <Text style={[styles.dateText, { color: textPrimary }, !startDate && styles.placeholderText]}>
                {startDate
                  ? `${formatDate(startDate)}${endDate ? ` – ${formatDate(endDate)}` : ''}`
                  : 'Select dates'}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.column}>
            <Text style={[styles.sectionLabel, { color: isDark ? '#A5B4FC' : '#535C64' }]}>HOW MANY DAYS?</Text>
            <View style={[styles.inputContainer, { backgroundColor: cardBg, borderColor: cardBorder }]}>
              <Ionicons name="time-outline" size={17} color={accentColor} />
              <Text style={[styles.dateText, { color: textPrimary }]}>
                {numberOfDays ? `${numberOfDays} days` : 'Select dates'}
              </Text>
            </View>
          </View>
        </View>

        {/* BUDGET */}
        <Text style={[styles.sectionLabel, { color: isDark ? '#A5B4FC' : '#535C64' }]}>
          WHAT'S YOUR BUDGET?
        </Text>
        <View style={styles.budgetRow}>
          {BUDGET_OPTIONS.map((opt) => {
            const isSelected = budget === opt.id;
            return (
              <TouchableOpacity
                key={opt.id}
                activeOpacity={0.8}
                onPress={() => setBudget(opt.id)}
                style={[
                  styles.budgetCard,
                  { backgroundColor: cardBg, borderColor: cardBorder },
                  isSelected && {
                    borderColor: accentColor,
                    backgroundColor: isDark ? 'rgba(29, 76, 125, 0.25)' : '#EFF8FF',
                  },
                ]}
              >
                <Text style={styles.budgetIcon}>{opt.icon}</Text>
                <Text
                  style={[
                    styles.budgetTitle,
                    { color: isSelected ? accentColor : textPrimary },
                  ]}
                >
                  {opt.label}
                </Text>
                <Text
                  style={[
                    styles.budgetDesc,
                    { color: isSelected ? (isDark ? '#93C5FD' : '#1D4C7D') : textSec },
                  ]}
                  numberOfLines={2}
                >
                  {opt.desc}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* BOOKINGS */}
        <Text style={[styles.sectionLabel, { color: isDark ? '#A5B4FC' : '#535C64' }]}>
          ALREADY BOOKED ANYTHING?
        </Text>
        <View style={styles.bookingGrid}>
          {[
            { title: 'Flights', icon: 'airplane-outline' as const },
            { title: 'Hotel', icon: 'business-outline' as const },
            { title: 'Transport', icon: 'car-outline' as const },
            { title: 'Nothing yet', icon: 'ban-outline' as const },
          ].map((item) => {
            const selected = selectedBookings[item.title];

            return (
              <TouchableOpacity
                key={item.title}
                activeOpacity={0.8}
                style={[
                  styles.bookingCard,
                  { backgroundColor: cardBg, borderColor: cardBorder },
                  selected && {
                    borderColor: accentColor,
                    backgroundColor: isDark ? 'rgba(29, 76, 125, 0.2)' : '#EFF8FF',
                  },
                ]}
                onPress={() => openBooking(item.title)}
              >
                <View
                  style={[
                    styles.bookingIcon,
                    { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F5F6F5' },
                    selected && { backgroundColor: isDark ? 'rgba(29, 76, 125, 0.4)' : '#DCEFFF' },
                  ]}
                >
                  <Ionicons
                    name={item.icon}
                    size={17}
                    color={selected ? accentColor : textSec}
                  />
                </View>

                <View style={styles.bookingTextArea}>
                  <Text
                    style={[
                      styles.bookingText,
                      { color: textPrimary },
                      selected && { color: isDark ? '#93C5FD' : '#1d4c7d', fontWeight: '700' },
                    ]}
                  >
                    {item.title}
                  </Text>

                  {selected && item.title !== 'Nothing yet' && (
                    <Text numberOfLines={1} style={[styles.bookingSummary, { color: isDark ? '#7AA0C4' : '#84919B' }]}>
                      {getBookingSummary(item.title)}
                    </Text>
                  )}
                </View>

                {selected && (
                  <Ionicons name="checkmark-circle" size={17} color={accentColor} />
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* CONTINUE */}
        <TouchableOpacity
          style={[styles.continueButton, { backgroundColor: accentColor }]}
          activeOpacity={0.85}
          onPress={handleContinue}
        >
          <Text style={styles.continueText}>Continue to Trip Plan</Text>
          <Ionicons name="arrow-forward" size={17} color="#FFFFFF" />
        </TouchableOpacity>

        <View style={{ height: 25 }} />
      </ScrollView>

      {/* =====================================================
          CALENDAR MODAL
      ===================================================== */}
      <Modal
        visible={calendarVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setCalendarVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setCalendarVisible(false)}>
            <BlurView intensity={30} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
          </Pressable>

          <View style={[styles.calendarCard, { backgroundColor: cardBg }]}>
            <View style={styles.calendarHeader}>
              <View>
                <Text style={[styles.calendarTitle, { color: textPrimary }]}>Select travel dates</Text>
                <Text style={[styles.calendarSubtitle, { color: textSec }]}>
                  {calendarSelection === 'start' ? 'Choose your start date' : 'Choose your end date'}
                </Text>
              </View>

              <TouchableOpacity
                style={[styles.closeCircle, { backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : '#F5F6F6' }]}
                onPress={() => setCalendarVisible(false)}
              >
                <Ionicons name="close" size={19} color={textPrimary} />
              </TouchableOpacity>
            </View>

            <View style={[styles.selectedDateBox, { backgroundColor: isDark ? 'rgba(29,76,125,0.15)' : '#F5FAFE', borderColor: isDark ? 'rgba(29,76,125,0.3)' : '#DCEFFB' }]}>
              <View>
                <Text style={styles.selectedDateLabel}>START</Text>
                <Text style={[styles.selectedDateValue, { color: textPrimary }]}>
                  {startDate ? formatFullDate(startDate) : 'Select'}
                </Text>
              </View>

              <Ionicons name="arrow-forward" size={18} color="#9BA2A9" />

              <View>
                <Text style={styles.selectedDateLabel}>END</Text>
                <Text style={[styles.selectedDateValue, { color: textPrimary }]}>
                  {endDate ? formatFullDate(endDate) : 'Select'}
                </Text>
              </View>
            </View>

            <View style={styles.monthHeader}>
              <TouchableOpacity
                style={[styles.monthArrow, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F7F7F6' }]}
                onPress={goToPreviousMonth}
              >
                <Ionicons name="chevron-back" size={18} color={textPrimary} />
              </TouchableOpacity>

              <Text style={[styles.monthTitle, { color: textPrimary }]}>
                {MONTHS[calendarMonth.getMonth()]} {calendarMonth.getFullYear()}
              </Text>

              <TouchableOpacity
                style={[styles.monthArrow, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F7F7F6' }]}
                onPress={goToNextMonth}
              >
                <Ionicons name="chevron-forward" size={18} color={textPrimary} />
              </TouchableOpacity>
            </View>

            <View style={styles.weekRow}>
              {WEEK_DAYS.map((day, index) => (
                <Text key={`${day}-${index}`} style={styles.weekDay}>
                  {day}
                </Text>
              ))}
            </View>

            <View style={styles.calendarGrid}>
              {calendarDays.map(({ date, currentMonth }, index) => {
                const isStart = sameDay(date, startDate);
                const isEnd = sameDay(date, endDate);
                const inRange =
                  startDate &&
                  endDate &&
                  dateOnly(date) >= dateOnly(startDate) &&
                  dateOnly(date) <= dateOnly(endDate);

                return (
                  <TouchableOpacity
                    key={`${date.toISOString()}-${index}`}
                    activeOpacity={0.75}
                    onPress={() => handleCalendarDatePress(date)}
                    style={[
                      styles.calendarDay,
                      inRange && { backgroundColor: isDark ? 'rgba(29, 76, 125, 0.25)' : '#EDF7FE' },
                      isStart && { backgroundColor: accentColor, borderTopLeftRadius: 20, borderBottomLeftRadius: 20 },
                      isEnd && { backgroundColor: accentColor, borderTopRightRadius: 20, borderBottomRightRadius: 20 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.calendarDayText,
                        { color: textPrimary },
                        !currentMonth && styles.otherMonthText,
                        inRange && { color: isDark ? '#93C5FD' : '#1d4c7d', fontWeight: '700' },
                        (isStart || isEnd) && { color: '#FFFFFF', fontWeight: '800' },
                      ]}
                    >
                      {date.getDate()}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.calendarFooter}>
              <Text style={styles.calendarHint}>
                {calendarSelection === 'start' ? 'Tap a date to start your trip' : 'Now select your return date'}
              </Text>
              {numberOfDays && (
                <Text style={[styles.calendarDaysCount, { color: accentColor }]}>{numberOfDays} days</Text>
              )}
            </View>

            <TouchableOpacity
              style={[styles.calendarDoneButton, { backgroundColor: accentColor }]}
              onPress={() => {
                if (startDate && endDate) {
                  setCalendarVisible(false);
                }
              }}
            >
              <Text style={styles.calendarDoneText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* =====================================================
          BOOKING DETAILS MODAL
      ===================================================== */}
      <Modal
        visible={bookingModalVisible}
        transparent
        animationType="fade"
        onRequestClose={closeBookingModal}
      >
        <View style={styles.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={closeBookingModal}>
            <BlurView intensity={30} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
          </Pressable>

          <View style={[styles.bookingModal, { backgroundColor: cardBg }]}>
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {/* MODAL HEADER */}
              <View style={styles.bookingModalHeader}>
                <View style={styles.bookingModalTitleArea}>
                  <View style={[styles.largeModalIcon, { backgroundColor: isDark ? 'rgba(29, 76, 125, 0.25)' : '#EDF7FE' }]}>
                    <Ionicons
                      name={
                        activeBooking === 'Flights'
                          ? 'airplane-outline'
                          : activeBooking === 'Hotel'
                          ? 'business-outline'
                          : 'car-outline'
                      }
                      size={22}
                      color={accentColor}
                    />
                  </View>

                  <View>
                    <Text style={[styles.bookingModalTitle, { color: textPrimary }]}>{activeBooking} details</Text>
                    <Text style={[styles.bookingModalSubtitle, { color: textSec }]}>Add your existing booking</Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={[styles.closeCircle, { backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : '#F5F6F6' }]}
                  onPress={closeBookingModal}
                >
                  <Ionicons name="close" size={19} color={textPrimary} />
                </TouchableOpacity>
              </View>

              {/* =================================================
                  FLIGHT DETAILS
              ================================================= */}
              {activeBooking === 'Flights' && (
                <View>
                  {/* IMPORT VIA PNR */}
                  <View style={[styles.pnrImportCard, { backgroundColor: isDark ? 'rgba(29, 76, 125, 0.12)' : '#F4FAFF', borderColor: isDark ? 'rgba(29, 76, 125, 0.3)' : '#DCEFFB' }]}>
                    <View style={styles.pnrHeader}>
                      <View style={[styles.pnrIcon, { backgroundColor: isDark ? 'rgba(29, 76, 125, 0.3)' : '#DCEFFF' }]}>
                        <Ionicons name="scan-outline" size={19} color={accentColor} />
                      </View>

                      <View style={styles.pnrHeaderText}>
                        <Text style={[styles.pnrTitle, { color: textPrimary }]}>Import via PNR</Text>
                        <Text style={[styles.pnrSubtitle, { color: textSec }]}>
                          Enter your PNR to automatically fetch flight details.
                        </Text>
                      </View>
                    </View>

                    <Text style={[styles.modalFieldLabel, { color: textSec }]}>PNR NUMBER</Text>

                    <View style={[styles.pnrInputRow, { backgroundColor: isDark ? 'rgba(15,23,42,0.8)' : '#FFFFFF', borderColor: cardBorder, paddingRight: 6 }]}>
                      <TextInput
                        value={pnr}
                        onChangeText={handlePNRChange}
                        placeholder="e.g. LHR011, LHR001"
                        placeholderTextColor={isDark ? '#64748B' : '#A3AAB1'}
                        autoCapitalize="characters"
                        returnKeyType="search"
                        onSubmitEditing={() => importPNR(pnr)}
                        style={[styles.pnrInput, { color: textPrimary, flex: 1, paddingVertical: 8 }]}
                      />

                      <TouchableOpacity
                        style={{
                          backgroundColor: accentColor,
                          paddingHorizontal: 12,
                          paddingVertical: 7,
                          borderRadius: 8,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 5,
                        }}
                        onPress={() => importPNR(pnr)}
                        disabled={pnrImporting || !pnr.trim()}
                        activeOpacity={0.8}
                      >
                        {pnrImporting ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <Ionicons name="cloud-download-outline" size={15} color="#FFFFFF" />
                        )}
                        <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 12 }}>
                          {pnrImporting ? 'Fetching...' : 'Fetch'}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {pnrError ? (
                      <Text style={styles.pnrError}>{pnrError}</Text>
                    ) : pnrImported ? (
                      <Text style={styles.pnrSuccess}>Flight details imported successfully ✓</Text>
                    ) : (
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: 4 }}>
                        <Text style={styles.pnrHint}>Quick test PNRs:</Text>
                        <TouchableOpacity onPress={() => { setPnr('LHR011'); importPNR('LHR011'); }}>
                          <Text style={[styles.pnrHint, { color: accentColor, fontWeight: '800', textDecorationLine: 'underline' }]}>
                            LHR011
                          </Text>
                        </TouchableOpacity>
                        <Text style={styles.pnrHint}>•</Text>
                        <TouchableOpacity onPress={() => { setPnr('LHR001'); importPNR('LHR001'); }}>
                          <Text style={[styles.pnrHint, { color: accentColor, fontWeight: '800', textDecorationLine: 'underline' }]}>
                            LHR001
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>

                  {/* IMPORTED FLIGHT SUMMARY */}
                  {pnrImported && (
                    <View style={[styles.importedFlightCard, { backgroundColor: isDark ? 'rgba(15,23,42,0.9)' : '#FFFFFF', borderColor: cardBorder }]}>
                      <View style={styles.importedFlightTop}>
                        <View>
                          <Text style={[styles.importedAirline, { color: textPrimary }]}>
                            {bookingDetails.flight.airline}
                          </Text>
                          <Text style={[styles.importedFlightNumber, { color: textSec }]}>
                            {bookingDetails.flight.flightNumber}
                          </Text>
                        </View>

                        <View style={styles.confirmedBadge}>
                          <View style={styles.confirmedDot} />
                          <Text style={styles.confirmedText}>
                            {bookingDetails.flight.status || 'Confirmed'}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.routeRow}>
                        <View style={styles.routeLocation}>
                          <Text style={[styles.routeCode, { color: textPrimary }]}>{bookingDetails.flight.from}</Text>
                          <Text style={styles.routeTime}>{bookingDetails.flight.departure}</Text>
                        </View>

                        <View style={styles.routeMiddle}>
                          <View style={[styles.routeLine, { backgroundColor: cardBorder }]} />
                          <Ionicons name="airplane" size={15} color={accentColor} />
                          <View style={[styles.routeLine, { backgroundColor: cardBorder }]} />
                        </View>

                        <View style={[styles.routeLocation, { alignItems: 'flex-end' }]}>
                          <Text style={[styles.routeCode, { color: textPrimary }]}>{bookingDetails.flight.to}</Text>
                          <Text style={styles.routeTime}>{bookingDetails.flight.arrival}</Text>
                        </View>
                      </View>

                      <View style={[styles.flightInfoGrid, { borderTopColor: cardBorder }]}>
                        <FlightInfo label="PASSENGER" value={bookingDetails.flight.passengerName} textPrimary={textPrimary} />
                        <FlightInfo label="CLASS" value={bookingDetails.flight.class} textPrimary={textPrimary} />
                        <FlightInfo label="SEAT" value={bookingDetails.flight.seat} textPrimary={textPrimary} />
                        <FlightInfo label="DURATION" value={bookingDetails.flight.duration} textPrimary={textPrimary} />
                        {bookingDetails.flight.via && <FlightInfo label="VIA" value={bookingDetails.flight.via} textPrimary={textPrimary} />}
                        {bookingDetails.flight.layoverDuration && (
                          <FlightInfo label="LAYOVER" value={bookingDetails.flight.layoverDuration} textPrimary={textPrimary} />
                        )}
                        <FlightInfo label="MEAL" value={bookingDetails.flight.mealPreference} textPrimary={textPrimary} />
                        <FlightInfo label="BAGGAGE" value={bookingDetails.flight.baggageAllowance} textPrimary={textPrimary} />
                      </View>
                    </View>
                  )}

                  {/* AIRLINE & FLIGHT NUMBER MANUAL */}
                  <Text style={[styles.modalFieldLabel, { color: textSec }]}>AIRLINE</Text>
                  <ModalInput
                    placeholder="e.g. IndiGo"
                    value={bookingDetails.flight.airline}
                    onChangeText={(value: string) => updateBookingField('flight', 'airline', value)}
                    isDark={isDark}
                    textPrimary={textPrimary}
                    cardBorder={cardBorder}
                  />

                  <Text style={[styles.modalFieldLabel, { color: textSec }]}>FLIGHT NUMBER</Text>
                  <ModalInput
                    placeholder="e.g. 6E 234"
                    value={bookingDetails.flight.flightNumber}
                    onChangeText={(value: string) => updateBookingField('flight', 'flightNumber', value)}
                    isDark={isDark}
                    textPrimary={textPrimary}
                    cardBorder={cardBorder}
                  />

                  {/* DEPARTURE / ARRIVAL */}
                  <View style={styles.modalTwoColumns}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.modalFieldLabel, { color: textSec }]}>DEPARTURE</Text>
                      <ModalInput
                        placeholder="Mumbai"
                        value={bookingDetails.flight.departure}
                        onChangeText={(value: string) => updateBookingField('flight', 'departure', value)}
                        isDark={isDark}
                        textPrimary={textPrimary}
                        cardBorder={cardBorder}
                      />
                    </View>

                    <View style={{ width: 10 }} />

                    <View style={{ flex: 1 }}>
                      <Text style={[styles.modalFieldLabel, { color: textSec }]}>ARRIVAL</Text>
                      <ModalInput
                        placeholder="Goa"
                        value={bookingDetails.flight.arrival}
                        onChangeText={(value: string) => updateBookingField('flight', 'arrival', value)}
                        isDark={isDark}
                        textPrimary={textPrimary}
                        cardBorder={cardBorder}
                      />
                    </View>
                  </View>

                  {/* PASSPORT */}
                  <View style={[styles.passportRow, { backgroundColor: isDark ? 'rgba(15,23,42,0.6)' : '#F8FAFB', borderColor: cardBorder }]}>
                    <View style={[styles.passportIcon, { backgroundColor: isDark ? 'rgba(29,76,125,0.25)' : '#EAF5FC' }]}>
                      <Ionicons name="document-text-outline" size={17} color={accentColor} />
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text style={[styles.passportTitle, { color: textPrimary }]}>Passport required</Text>
                      <Text style={[styles.passportSubtitle, { color: textSec }]}>
                        Based on imported flight information
                      </Text>
                    </View>

                    <Ionicons
                      name={bookingDetails.flight.passportRequired ? 'checkmark-circle' : 'close-circle'}
                      size={21}
                      color={bookingDetails.flight.passportRequired ? '#63B88B' : '#B8BEC3'}
                    />
                  </View>
                </View>
              )}

              {/* =================================================
                  HOTEL DETAILS
              ================================================= */}
              {activeBooking === 'Hotel' && (
                <View>
                  <Text style={[styles.modalFieldLabel, { color: textSec }]}>HOTEL NAME</Text>
                  <ModalInput
                    placeholder="e.g. Taj Mahal Palace or Marriott"
                    value={bookingDetails.hotel.hotelName}
                    onChangeText={handleHotelSearchChange}
                    isDark={isDark}
                    textPrimary={textPrimary}
                    cardBorder={cardBorder}
                  />

                  {/* Geoapify Hotel Autocomplete Suggestions */}
                  {hotelSuggestions.length > 0 && (
                    <View
                      style={{
                        backgroundColor: isDark ? 'rgba(20, 29, 48, 0.98)' : '#FFFFFF',
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: cardBorder,
                        marginBottom: 12,
                        marginTop: -6,
                        overflow: 'hidden',
                        elevation: 4,
                      }}
                    >
                      {hotelSuggestions.slice(0, 8).map((item) => (
                        <TouchableOpacity
                          key={item.id}
                          onPress={() => selectHotelSuggestion(item)}
                          style={{
                            paddingHorizontal: 12,
                            paddingVertical: 10,
                            borderBottomWidth: 0.5,
                            borderBottomColor: cardBorder,
                            flexDirection: 'row',
                            alignItems: 'center',
                          }}
                        >
                          <Ionicons name="business-outline" size={16} color="#1d4c7d" style={{ marginRight: 8 }} />
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 13, fontWeight: '700', color: textPrimary }} numberOfLines={1}>
                              {item.name}
                            </Text>
                            <Text style={{ fontSize: 11, color: textSec }} numberOfLines={1}>
                              {item.address}
                            </Text>
                          </View>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}

                  <Text style={[styles.modalFieldLabel, { color: textSec }]}>LOCATION</Text>
                  <ModalInput
                    placeholder="e.g. Colaba, Mumbai"
                    value={bookingDetails.hotel.location}
                    onChangeText={(value: string) => updateBookingField('hotel', 'location', value)}
                    isDark={isDark}
                    textPrimary={textPrimary}
                    cardBorder={cardBorder}
                  />

                  <View style={styles.modalTwoColumns}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.modalFieldLabel, { color: textSec }]}>CHECK-IN</Text>
                      <ModalInput
                        placeholder="12 Dec"
                        value={bookingDetails.hotel.checkIn}
                        onChangeText={(value: string) => updateBookingField('hotel', 'checkIn', value)}
                        isDark={isDark}
                        textPrimary={textPrimary}
                        cardBorder={cardBorder}
                      />
                    </View>

                    <View style={{ width: 10 }} />

                    <View style={{ flex: 1 }}>
                      <Text style={[styles.modalFieldLabel, { color: textSec }]}>CHECK-OUT</Text>
                      <ModalInput
                        placeholder="18 Dec"
                        value={bookingDetails.hotel.checkOut}
                        onChangeText={(value: string) => updateBookingField('hotel', 'checkOut', value)}
                        isDark={isDark}
                        textPrimary={textPrimary}
                        cardBorder={cardBorder}
                      />
                    </View>
                  </View>
                </View>
              )}

              {/* =================================================
                  TRANSPORT DETAILS
              ================================================= */}
              {activeBooking === 'Transport' && (
                <View>
                  <Text style={[styles.modalFieldLabel, { color: textSec }]}>TRANSPORT TYPE</Text>
                  <ModalInput
                    placeholder="e.g. Cab / Rental SUV"
                    value={bookingDetails.transport.type}
                    onChangeText={(value: string) => updateBookingField('transport', 'type', value)}
                    isDark={isDark}
                    textPrimary={textPrimary}
                    cardBorder={cardBorder}
                  />

                  <Text style={[styles.modalFieldLabel, { color: textSec }]}>PICKUP LOCATION</Text>
                  <ModalInput
                    placeholder="e.g. Goa Airport"
                    value={bookingDetails.transport.pickup}
                    onChangeText={(value: string) => updateBookingField('transport', 'pickup', value)}
                    isDark={isDark}
                    textPrimary={textPrimary}
                    cardBorder={cardBorder}
                  />

                  <Text style={[styles.modalFieldLabel, { color: textSec }]}>DROP-OFF LOCATION</Text>
                  <ModalInput
                    placeholder="e.g. Resort Hotel"
                    value={bookingDetails.transport.dropoff}
                    onChangeText={(value: string) => updateBookingField('transport', 'dropoff', value)}
                    isDark={isDark}
                    textPrimary={textPrimary}
                    cardBorder={cardBorder}
                  />

                  <Text style={[styles.modalFieldLabel, { color: textSec }]}>ADDITIONAL DETAILS</Text>
                  <ModalInput
                    placeholder="Any important notes or drivers..."
                    value={bookingDetails.transport.details}
                    multiline
                    onChangeText={(value: string) => updateBookingField('transport', 'details', value)}
                    isDark={isDark}
                    textPrimary={textPrimary}
                    cardBorder={cardBorder}
                  />
                </View>
              )}

              {/* SAVE BUTTON */}
              <TouchableOpacity
                style={[styles.saveBookingButton, { backgroundColor: accentColor }]}
                onPress={closeBookingModal}
              >
                <Text style={styles.saveBookingText}>Save Details</Text>
                <Ionicons name="checkmark" size={18} color="#FFFFFF" />
              </TouchableOpacity>

              <View style={{ height: 20 }} />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

/*
=============================================================
REUSABLE MODAL INPUT
=============================================================
*/

function ModalInput({
  placeholder,
  value,
  onChangeText,
  multiline = false,
  isDark = false,
  textPrimary = '#000',
  cardBorder = '#E9E9E7',
}: {
  placeholder: string;
  value: string;
  onChangeText: (v: string) => void;
  multiline?: boolean;
  isDark?: boolean;
  textPrimary?: string;
  cardBorder?: string;
}) {
  return (
    <View
      style={[
        styles.modalInputContainer,
        { backgroundColor: isDark ? 'rgba(15,23,42,0.8)' : '#FAFAF9', borderColor: cardBorder },
        multiline && styles.multilineInput,
      ]}
    >
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={isDark ? '#64748B' : '#A3AAB1'}
        style={[
          styles.modalInput,
          { color: textPrimary },
          multiline && {
            minHeight: 75,
            textAlignVertical: 'top',
          },
        ]}
        multiline={multiline}
      />
    </View>
  );
}

/*
=============================================================
FLIGHT INFO COMPONENT
=============================================================
*/

function FlightInfo({
  label,
  value,
  textPrimary = '#000',
}: {
  label: string;
  value: string;
  textPrimary?: string;
}) {
  if (!value) return null;

  return (
    <View style={styles.flightInfoItem}>
      <Text style={styles.flightInfoLabel}>{label}</Text>
      <Text style={[styles.flightInfoValue, { color: textPrimary }]} numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}

/*
=============================================================
STYLES
=============================================================
*/

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'ios' ? 16 : 22,
    paddingBottom: 30,
  },
  topHeader: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: 'rgba(29, 76, 125, 0.12)',
  },
  stepText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  titleContainer: {
    marginTop: 22,
    marginBottom: 22,
  },
  title: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  subtitle: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 18,
    maxWidth: 330,
  },
  sectionLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.4,
    marginBottom: 7,
    marginTop: 6,
  },
  inputContainer: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    marginBottom: 16,
    elevation: 1,
  },
  input: {
    flex: 1,
    marginLeft: 10,
    fontSize: 13,
    fontWeight: '600',
  },
  dateText: {
    flex: 1,
    marginLeft: 10,
    fontSize: 12.5,
    fontWeight: '600',
  },
  placeholderText: {
    color: '#A6ACB2',
  },
  rupee: {
    fontSize: 16,
    fontWeight: '800',
  },
  twoColumnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  column: {
    flex: 1,
  },
  bookingGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginTop: 2,
    marginBottom: 10,
  },
  bookingCard: {
    width: '48.5%',
    minHeight: 56,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    marginBottom: 10,
    elevation: 1,
  },
  bookingIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
  },
  bookingTextArea: {
    flex: 1,
    marginLeft: 8,
  },
  bookingText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  bookingSummary: {
    fontSize: 9,
    marginTop: 2,
  },
  continueButton: {
    height: 50,
    borderRadius: 14,
    marginTop: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    shadowColor: '#1d4c7d',
    shadowOpacity: 0.3,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  continueText: {
    fontSize: 14,
    color: '#FFFFFF',
    fontWeight: '800',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(10, 15, 26, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  calendarCard: {
    width: '100%',
    maxWidth: 390,
    borderRadius: 22,
    padding: 18,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  calendarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  calendarTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  calendarSubtitle: {
    fontSize: 11,
    marginTop: 2,
  },
  closeCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  selectedDateBox: {
    marginTop: 15,
    padding: 12,
    borderRadius: 13,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selectedDateLabel: {
    fontSize: 8,
    fontWeight: '800',
    color: '#7AA0C4',
    letterSpacing: 0.5,
  },
  selectedDateValue: {
    fontSize: 11.5,
    fontWeight: '700',
    marginTop: 3,
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
    marginBottom: 10,
  },
  monthArrow: {
    width: 32,
    height: 32,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
  },
  monthTitle: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  weekDay: {
    width: '14.285%',
    textAlign: 'center',
    fontSize: 10,
    color: '#8792A8',
    fontWeight: '700',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calendarDay: {
    width: '14.285%',
    height: 38,
    justifyContent: 'center',
    alignItems: 'center',
  },
  calendarDayText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  otherMonthText: {
    opacity: 0.3,
  },
  calendarFooter: {
    marginTop: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  calendarHint: {
    fontSize: 10,
    color: '#8792A8',
  },
  calendarDaysCount: {
    fontSize: 11,
    fontWeight: '800',
  },
  calendarDoneButton: {
    height: 42,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 12,
  },
  calendarDoneText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  bookingModal: {
    width: '100%',
    maxWidth: 390,
    maxHeight: '88%',
    borderRadius: 22,
    padding: 18,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  bookingModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  bookingModalTitleArea: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  largeModalIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  bookingModalTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  bookingModalSubtitle: {
    fontSize: 10.5,
    marginTop: 2,
  },
  modalFieldLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
    marginBottom: 5,
    marginTop: 4,
  },
  modalInputContainer: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
    justifyContent: 'center',
  },
  modalInput: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 12.5,
    fontWeight: '600',
  },
  multilineInput: {
    alignItems: 'stretch',
  },
  modalTwoColumns: {
    flexDirection: 'row',
  },
  pnrImportCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    marginBottom: 14,
  },
  pnrHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  pnrIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 9,
  },
  pnrHeaderText: {
    flex: 1,
  },
  pnrTitle: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  pnrSubtitle: {
    fontSize: 9.5,
    lineHeight: 13,
    marginTop: 2,
  },
  pnrInputRow: {
    minHeight: 42,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  pnrInput: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
  },
  importingText: {
    fontSize: 9.5,
    color: '#7AA0C4',
    fontWeight: '700',
  },
  pnrSuccess: {
    fontSize: 9.5,
    color: '#4E9E72',
    fontWeight: '700',
    marginTop: 5,
  },
  pnrHint: {
    fontSize: 9.5,
    color: '#8792A8',
    marginTop: 5,
  },
  pnrError: {
    fontSize: 9.5,
    color: '#EF4444',
    marginTop: 5,
  },
  importedFlightCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 13,
    marginBottom: 14,
  },
  importedFlightTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  importedAirline: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  importedFlightNumber: {
    fontSize: 10,
    marginTop: 2,
  },
  confirmedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(78,158,114,0.14)',
    borderRadius: 7,
    paddingHorizontal: 7,
    paddingVertical: 3.5,
  },
  confirmedDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#4E9E72',
    marginRight: 4,
  },
  confirmedText: {
    fontSize: 8.5,
    color: '#4E9E72',
    fontWeight: '800',
  },
  routeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
  },
  routeLocation: {
    width: 82,
  },
  routeCode: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  routeTime: {
    fontSize: 8.5,
    color: '#8792A8',
    marginTop: 2,
  },
  routeMiddle: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  routeLine: {
    height: 1,
    flex: 1,
  },
  flightInfoGrid: {
    marginTop: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  flightInfoItem: {
    width: '50%',
    marginBottom: 8,
    paddingRight: 6,
  },
  flightInfoLabel: {
    fontSize: 7.5,
    color: '#8792A8',
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  flightInfoValue: {
    fontSize: 9.5,
    fontWeight: '700',
    marginTop: 2,
  },
  passportRow: {
    minHeight: 50,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    marginTop: 4,
    marginBottom: 14,
  },
  passportIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  passportTitle: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  passportSubtitle: {
    fontSize: 8.5,
    marginTop: 1,
  },
  saveBookingButton: {
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 7,
    marginTop: 6,
  },
  saveBookingText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  budgetRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },
  budgetCard: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  budgetIcon: {
    fontSize: 22,
    marginBottom: 6,
  },
  budgetTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    marginBottom: 4,
    textAlign: 'center',
  },
  budgetDesc: {
    fontSize: 10,
    textAlign: 'center',
    lineHeight: 13,
  },
});
