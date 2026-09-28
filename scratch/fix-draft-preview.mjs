import fs from 'fs';

const filePath = 'c:/Users/amruth.ks/Desktop/Tria/src/app/draft-preview.tsx';
let content = fs.readFileSync(filePath, 'utf8');

// 1. Fix allDaysForSwap and currentDayActsForMove
const oldDaysSwap = `  const allDaysForSwap: SemiAiDayDto[] = useMemo(() => {
    return draftResult.days.map((d) => {
      const acts = itinerary[d.day] || [];
      return {
        dayNumber: d.day,
        date: d.date,
        theme: d.title,
        activities: acts.map((a) => ({
          id: String(a.id),
          title: a.title,
          category: a.genre || 'Attraction',
          startTime: a.time,
          endTime: a.endTime || a.time,
          durationMinutes: a.durationMinutes || 60,
          travelTimeMinutes: a.travelTimeMinutes || 0,
          location: a.location,
          latitude: a.latitude,
          longitude: a.longitude,
          imageUrl: a.imageUrl,
          description: a.description,
          isFixed: (a as any).isFixed || false,
        })),
      };
    });
  }, [draftResult.days, itinerary]);

  const currentDayActsForMove: SemiAiActivityDto[] = useMemo(() => {
    if (!actionMenuAct) return [];
    const acts = itinerary[actionMenuAct.day] || [];
    return acts.map((a) => ({
      id: String(a.id),
      title: a.title,
      category: a.genre || 'Attraction',
      startTime: a.time,
      endTime: a.endTime || a.time,
      durationMinutes: a.durationMinutes || 60,
      travelTimeMinutes: a.travelTimeMinutes || 0,
      location: a.location,
      latitude: a.latitude,
      longitude: a.longitude,
      imageUrl: a.imageUrl,
      description: a.description,
      isFixed: (a as any).isFixed || false,
    }));
  }, [actionMenuAct, itinerary]);`;

const newDaysSwap = `  const allDaysForSwap: SemiAiDayDto[] = useMemo(() => {
    return draftResult.days.map((d) => {
      const acts = itinerary[d.day] || [];
      return {
        dayNumber: d.day,
        date: d.date,
        title: d.formattedDate || d.date || \`Day \${d.day}\`,
        activities: acts.map((a) => ({
          id: String(a.id),
          type: 'activity',
          title: a.title,
          category: a.genre || 'Attraction',
          startTime: a.time,
          endTime: a.endTime || a.time,
          durationMinutes: a.durationMinutes || 60,
          travelTimeMinutes: a.travelTimeMinutes || 0,
          location: a.location,
          latitude: a.latitude,
          longitude: a.longitude,
          imageUrl: a.imageUrl,
          description: a.description,
          isFixed: Boolean((a as any).isFixed),
        })),
      };
    });
  }, [draftResult.days, itinerary]);

  const currentDayActsForMove: SemiAiActivityDto[] = useMemo(() => {
    if (!actionMenuAct) return [];
    const acts = itinerary[actionMenuAct.day] || [];
    return acts.map((a) => ({
      id: String(a.id),
      type: 'activity',
      title: a.title,
      category: a.genre || 'Attraction',
      startTime: a.time,
      endTime: a.endTime || a.time,
      durationMinutes: a.durationMinutes || 60,
      travelTimeMinutes: a.travelTimeMinutes || 0,
      location: a.location,
      latitude: a.latitude,
      longitude: a.longitude,
      imageUrl: a.imageUrl,
      description: a.description,
      isFixed: Boolean((a as any).isFixed),
    }));
  }, [actionMenuAct, itinerary]);`;

content = content.replace(oldDaysSwap, newDaysSwap);

// 2. Fix executeAction calls
const oldDeleteCall = `      setDeleteConfirmVisible(false);
      await useContextualAiStore.getState().executeAction(
        'delete_as_free_time',
        undefined,
        undefined,
        undefined,
        undefined,
        true
      );`;

const newDeleteCall = `      setDeleteConfirmVisible(false);
      await useContextualAiStore.getState().executeAction(
        'delete_as_free_time',
        true
      );`;

content = content.replace(oldDeleteCall, newDeleteCall);

const oldMoveCall = `      setMoveSameDayVisible(false);
      await useContextualAiStore.getState().executeAction(
        'move_same_day',
        undefined,
        newPosition,
        undefined,
        undefined,
        false
      );`;

const newMoveCall = `      setMoveSameDayVisible(false);
      await useContextualAiStore.getState().executeAction(
        'move_same_day',
        false,
        { targetPosition: newPosition }
      );`;

content = content.replace(oldMoveCall, newMoveCall);

const oldSwapCall = `      setSwapAnotherDayVisible(false);
      await useContextualAiStore.getState().executeAction(
        'swap_another_day',
        undefined,
        undefined,
        targetDayNumber,
        undefined,
        false,
        {
          targetDayNumber,
          targetDayActivities: targetDayActs,
        }
      );`;

const newSwapCall = `      setSwapAnotherDayVisible(false);
      await useContextualAiStore.getState().executeAction(
        'swap_another_day',
        false,
        {
          targetDayNumber,
          targetDayActivities: targetDayActs,
        }
      );`;

content = content.replace(oldSwapCall, newSwapCall);

// 3. Add handleOpenAskAiItem right after handleOpenAddPlaceForFreeTime
const askAiItemFunc = `

  const handleOpenAskAiItem = (item: any, dayItem: any, idx: number) => {
    const prevItem = idx > 0 ? dayItem.activities[idx - 1] : undefined;
    const nextItem = idx < dayItem.activities.length - 1 ? dayItem.activities[idx + 1] : undefined;
    const currentDayActs = useItineraryStore.getState().itinerary[dayItem.day] || [];
    const dayActsPayload = currentDayActs.map((act) => ({
      id: String(act.id),
      title: act.title,
      category: act.genre || 'Attraction',
      startTime: act.time,
      endTime: act.endTime || act.time,
      durationMinutes: act.durationMinutes || 60,
      travelTimeMinutes: act.travelTimeMinutes || 0,
      location: act.location,
      latitude: act.latitude,
      longitude: act.longitude,
      imageUrl: act.imageUrl,
      description: act.description,
      isFixed: (act as any).isFixed || false,
    }));

    setActionMenuAct({ id: String(item.id), title: item.title, day: dayItem.day });

    openContextualAi(
      {
        id: item.id,
        title: item.title,
        category: item.genre || (item.activity as any)?.category,
        destination: destinationParam || 'Destination',
        time: item.time,
        endTime: item.endTime,
        durationMinutes: item.durationMinutes,
        location: item.activity?.location,
        latitude: item.activity?.latitude,
        longitude: item.activity?.longitude,
        description: item.description,
        imageUrl: item.activity?.imageUrl,
        dayNumber: dayItem.day,
        date: dayItem.date,
        isFixed: (item.activity as any)?.isFixed || false,
        previousActivity: prevItem ? {
          title: prevItem.title,
          category: prevItem.genre || (prevItem.activity as any)?.category,
          location: prevItem.activity?.location,
          time: prevItem.time,
          latitude: prevItem.activity?.latitude,
          longitude: prevItem.activity?.longitude,
        } : undefined,
        nextActivity: nextItem ? {
          title: nextItem.title,
          category: nextItem.genre || (nextItem.activity as any)?.category,
          location: nextItem.activity?.location,
          time: nextItem.time,
          latitude: nextItem.activity?.latitude,
          longitude: nextItem.activity?.longitude,
        } : undefined,
        rawActivity: item,
      },
      {
        tripId: params.tripId ? String(params.tripId) : undefined,
        dayActivities: dayActsPayload,
        onActivityReplaced: handleDraftActivityReplaced,
        onDayRestored: handleDraftDayRestored,
      }
    );
  };`;

const anchor = '  const handleOpenDraftModal = () => {';
if (content.includes(anchor)) {
  content = content.replace(anchor, askAiItemFunc + '\n\n' + anchor);
} else {
  console.error('Could not find anchor for handleOpenDraftModal');
  process.exit(1);
}

fs.writeFileSync(filePath, content, 'utf8');
console.log('Successfully fixed draft-preview.tsx');
