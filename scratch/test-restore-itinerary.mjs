// Wait, let's test pure JS implementation of restoreItineraryFromData to verify output
function restoreItineraryFromDataTest(itineraryData) {
  if (!itineraryData) return {};

  let data = itineraryData;
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch {
      return {};
    }
  }

  const restored = {};

  if (data.days && Array.isArray(data.days)) {
    data.days.forEach((dayObj, index) => {
      const dNum = Number(dayObj.day ?? dayObj.dayNumber ?? dayObj.dayIndex ?? index + 1);
      const rawActivities = dayObj.activities || dayObj.items || dayObj.places || [];
      if (!Array.isArray(rawActivities)) return;

      const dayActivities = [];

      rawActivities.forEach((item, idx) => {
        if ((item.type === 'booking' || item.type === 'free_slot') && !item.activity) {
          return;
        }

        if (item.activity && typeof item.activity === 'object') {
          const act = item.activity;
          dayActivities.push({
            id: typeof act.id === 'number' ? act.id : Number(act.id) || idx + 100,
            time: act.time || item.time || '10:00 AM',
            endTime: act.endTime || item.endTime || '11:00 AM',
            title: act.title || item.title || 'Activity',
            duration: act.duration || `${act.durationMinutes || 60} mins`,
            icon: act.icon || 'location-outline',
            location: act.location || item.location || '',
            imageUrl: act.imageUrl || item.imageUrl || '',
            description: act.description || item.description || '',
            genre: act.genre || item.genre || 'General',
            durationMinutes: act.durationMinutes || item.durationMinutes || 60,
            startMinutes: act.startMinutes || item.startMinutes || 600,
            endMinutes: act.endMinutes || item.endMinutes || 660,
            openMinutes: act.openMinutes || item.openMinutes || 540,
            closeMinutes: act.closeMinutes || item.closeMinutes || 1260,
            suggestedAttire: act.suggestedAttire || item.suggestedAttire,
            warnings: Array.isArray(act.warnings) ? act.warnings : item.warnings || [],
          });
          return;
        }

        const rawId = item.id;
        const numericId =
          typeof rawId === 'number'
            ? rawId
            : typeof rawId === 'string'
            ? Number(rawId.replace(/^[^\d]+/, '')) || idx + 100
            : idx + 100;

        dayActivities.push({
          id: numericId,
          time: item.time || item.displayStartTime || '10:00 AM',
          endTime: item.endTime || item.displayEndTime || '11:00 AM',
          title: item.title || item.name || 'Activity',
          duration: item.durationMinutes
            ? `${item.durationMinutes} mins`
            : item.duration || '1 hr',
          icon: item.icon || 'location-outline',
          location: item.location || item.place?.address || item.address || '',
          imageUrl: item.imageUrl || item.place?.imageUrl || '',
          description: item.description || item.place?.description || '',
          genre: item.genre || item.place?.genre || 'General',
          durationMinutes: item.durationMinutes || 60,
          startMinutes: item.startMinutes || 600,
          endMinutes: item.endMinutes || 660,
          openMinutes: item.openMinutes || item.place?.openMinutes || 540,
          closeMinutes: item.closeMinutes || item.place?.closeMinutes || 1260,
          suggestedAttire: item.suggestedAttire,
          warnings: Array.isArray(item.warnings)
            ? item.warnings
            : item.conflictNotice
            ? [item.conflictNotice]
            : [],
        });
      });

      restored[dNum] = dayActivities;
    });

    return restored;
  }

  if (typeof data === 'object' && !Array.isArray(data)) {
    const keys = Object.keys(data).filter((k) => !isNaN(Number(k)));
    if (keys.length > 0) {
      keys.forEach((key) => {
        const dNum = Number(key);
        if (Array.isArray(data[key])) {
          restored[dNum] = data[key];
        }
      });
      return restored;
    }
  }

  return restored;
}

const sampleDraftResult = {
  days: [
    {
      day: 1,
      date: '2026-12-12',
      formattedDate: 'Dec 12, 2026',
      theme: 'Arrival & Beach Vibes',
      activitiesCount: 2,
      activities: [
        {
          id: 'day1-flight-arr',
          time: '10:15 AM',
          endTime: '10:45 AM',
          title: '✈️ Flight Landing',
          isBooking: true,
          type: 'booking',
        },
        {
          id: 'act-101',
          time: '11:30 AM',
          endTime: '12:30 PM',
          title: 'Baga Beach',
          description: 'Popular beach in North Goa',
          isBooking: false,
          type: 'activity',
          activity: {
            id: 101,
            time: '11:30 AM',
            endTime: '12:30 PM',
            title: 'Baga Beach',
            duration: '1 hr',
            icon: 'location-outline',
            location: 'Baga, North Goa',
            imageUrl: 'https://images.unsplash.com/photo-1506905925346-21bda4d32df4',
            description: 'Popular beach in North Goa',
            genre: 'BEACH_NATURE',
            durationMinutes: 60,
            startMinutes: 690,
            endMinutes: 750,
            openMinutes: 540,
            closeMinutes: 1260,
            suggestedAttire: 'Beachwear',
            warnings: [],
          },
        },
        {
          id: 'act-102',
          time: '04:00 PM',
          endTime: '05:30 PM',
          title: 'Fort Aguada',
          description: '17th-century Portuguese lighthouse and fort',
          isBooking: false,
          type: 'activity',
          activity: {
            id: 102,
            time: '04:00 PM',
            endTime: '05:30 PM',
            title: 'Fort Aguada',
            duration: '90 mins',
            icon: 'location-outline',
            location: 'Sinquerim, Goa',
            imageUrl: 'https://images.unsplash.com/photo-1599661046289',
            description: '17th-century Portuguese lighthouse and fort',
            genre: 'CULTURE_HISTORY',
            durationMinutes: 90,
            startMinutes: 960,
            endMinutes: 1050,
            openMinutes: 540,
            closeMinutes: 1080,
            suggestedAttire: 'Comfortable footwear',
            warnings: [],
          },
        },
      ],
    },
    {
      day: 2,
      date: '2026-12-13',
      formattedDate: 'Dec 13, 2026',
      theme: 'Heritage Exploration',
      activitiesCount: 1,
      activities: [
        {
          id: 'act-201',
          time: '10:00 AM',
          endTime: '11:30 AM',
          title: 'Basilica of Bom Jesus',
          description: 'UNESCO World Heritage Site',
          isBooking: false,
          type: 'activity',
          activity: {
            id: 201,
            time: '10:00 AM',
            endTime: '11:30 AM',
            title: 'Basilica of Bom Jesus',
            duration: '90 mins',
            icon: 'location-outline',
            location: 'Old Goa',
            imageUrl: 'https://images.unsplash.com/photo-1540959733332',
            description: 'UNESCO World Heritage Site',
            genre: 'CULTURE_HISTORY',
            durationMinutes: 90,
          },
        },
      ],
    },
  ],
};

const result = restoreItineraryFromDataTest(sampleDraftResult);
console.log('Restored Days:', Object.keys(result));
console.log('Day 1 Activities Count:', result[1].length);
console.log('Day 1 First Activity Title:', result[1][0].title);
console.log('Day 1 Second Activity Title:', result[1][1].title);
console.log('Day 2 Activities Count:', result[2].length);
console.log('Day 2 First Activity Title:', result[2][0].title);
