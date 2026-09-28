import fs from 'fs';
import path from 'path';

const filePath = 'c:/Users/amruth.ks/Desktop/Tria/src/app/draft-preview.tsx';
let content = fs.readFileSync(filePath, 'utf8');

// 1. Replace the Ask AI card button block
const askAiStartMarker = '{/* Ask AI button renders ONLY when card is selected */}';

const startIdx = content.indexOf(askAiStartMarker);
if (startIdx === -1) {
  console.error('Could not find askAiStartMarker');
  process.exit(1);
}

let endIdx = content.indexOf('</TouchableOpacity>', startIdx);
let closingViewIdx = content.indexOf('</View>', endIdx);
let closingCondIdx = content.indexOf(')}', closingViewIdx);
if (closingCondIdx === -1) {
  console.error('Could not find closing condition for Ask AI block');
  process.exit(1);
}
const fullEndIdx = closingCondIdx + 2;

const replacementActionBlock = `{/* Ask AI & Action Menu buttons */}
                                  {(() => {
                                    const isFreeTime =
                                      (item.genre as string)?.toLowerCase() === 'leisure' ||
                                      (item.activity as any)?.category?.toLowerCase() === 'leisure' ||
                                      item.title?.toLowerCase().includes('free time') ||
                                      item.title?.toLowerCase().includes('leisure');

                                    return (
                                      <View style={{ position: 'absolute', top: 10, right: 10, flexDirection: 'row', alignItems: 'center' }}>
                                        {isFreeTime && (
                                          <TouchableOpacity
                                            style={[
                                              styles.addPlaceBtn,
                                              {
                                                backgroundColor: isDark ? 'rgba(16, 185, 129, 0.15)' : '#ECFDF5',
                                                borderColor: isDark ? 'rgba(16, 185, 129, 0.4)' : '#A7F3D0',
                                                marginRight: isSelected ? 6 : 0,
                                              },
                                            ]}
                                            onPress={(e) => {
                                              e?.stopPropagation?.();
                                              handleOpenAddPlaceForFreeTime(item, dayItem, idx);
                                            }}
                                            activeOpacity={0.75}
                                            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                            accessibilityLabel={\`Add place during free time\`}
                                          >
                                            <Ionicons name="add" size={13} color="#10B981" style={{ marginRight: 2 }} />
                                            <Text style={[styles.addPlaceBtnText, { color: '#10B981' }]}>+ Add Place</Text>
                                          </TouchableOpacity>
                                        )}

                                        {isSelected && (
                                          <>
                                            <TouchableOpacity
                                              style={[
                                                styles.askAiCardBtn,
                                                {
                                                  backgroundColor: isDark ? 'rgba(99, 102, 241, 0.15)' : '#EEF2FF',
                                                  borderColor: isDark ? 'rgba(129, 140, 248, 0.35)' : '#C7D2FE',
                                                  marginRight: 6,
                                                },
                                              ]}
                                              onPress={(e) => {
                                                e?.stopPropagation?.();
                                                handleOpenAskAiItem(item, dayItem, idx);
                                              }}
                                              activeOpacity={0.75}
                                              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                              accessibilityLabel={\`Ask AI about \${item.title}\`}
                                            >
                                              <Ionicons
                                                name="sparkles"
                                                size={11}
                                                color={isDark ? '#A5B4FC' : '#4F46E5'}
                                                style={{ marginRight: 3 }}
                                              />
                                              <Text
                                                style={[
                                                  styles.askAiCardBtnText,
                                                  { color: isDark ? '#A5B4FC' : '#4F46E5' },
                                                ]}
                                              >
                                                Ask AI
                                              </Text>
                                            </TouchableOpacity>

                                            <TouchableOpacity
                                              style={[
                                                styles.threeDotCardBtn,
                                                {
                                                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#F1F5F9',
                                                  borderColor: isDark ? 'rgba(255, 255, 255, 0.15)' : '#CBD5E1',
                                                },
                                              ]}
                                              onPress={(e) => {
                                                e?.stopPropagation?.();
                                                handleOpenActionMenu({ id: String(item.id), title: item.title, day: dayItem.day });
                                              }}
                                              activeOpacity={0.75}
                                              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                              accessibilityLabel={\`More actions for \${item.title}\`}
                                            >
                                              <Ionicons
                                                name="ellipsis-horizontal"
                                                size={13}
                                                color={isDark ? '#E2E8F0' : '#475569'}
                                              />
                                            </TouchableOpacity>
                                          </>
                                        )}
                                      </View>
                                    );
                                  })()}`;

content = content.slice(0, startIdx) + replacementActionBlock + content.slice(fullEndIdx);

// 2. Free Slot Card update (add + Add Place)
content = content.replace(
  /\/\* Free Time Slot Card \*\/\s*<View[\s\S]*?styles\.freeTimeCard[\s\S]*?<\/View>\s*<\/View>/,
  `/* Free Time Slot Card */
                        <View
                          style={[
                            styles.freeTimeCard,
                            {
                              backgroundColor: colors.card,
                              borderColor: colors.cardBorder,
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                            },
                          ]}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                            <Ionicons name="time-outline" size={14} color={colors.textMuted} style={{ marginRight: 8 }} />
                            <View style={{ flex: 1 }}>
                              <Text style={[styles.freeTimeTitle, { color: colors.textPrimary }]}>
                                {item.title}
                              </Text>
                              <Text style={[styles.freeTimeSub, { color: colors.textSecondary }]}>
                                {item.time} — {item.endTime} ({item.placeDetails || 'Open window'})
                              </Text>
                            </View>
                          </View>
                          <TouchableOpacity
                            style={[
                              styles.addPlaceBtn,
                              {
                                backgroundColor: isDark ? 'rgba(16, 185, 129, 0.15)' : '#ECFDF5',
                                borderColor: isDark ? 'rgba(16, 185, 129, 0.4)' : '#A7F3D0',
                              },
                            ]}
                            onPress={() => handleOpenAddPlaceForFreeTime(item, dayItem, idx)}
                            activeOpacity={0.75}
                            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                          >
                            <Ionicons name="add" size={13} color="#10B981" style={{ marginRight: 2 }} />
                            <Text style={[styles.addPlaceBtnText, { color: '#10B981' }]}>+ Add Place</Text>
                          </TouchableOpacity>
                        </View>`
);

// 3. Modals before <ContextualUndoBanner />
const undoBannerMarker = '{/* ── CONTEXTUAL UNDO BANNER (PHASE 4+) ────────────────────────────── */}';
const modalsBlock = `{/* ── LEAVE ITINERARY GUARD MODAL (PHASE 5) ────────────────────────── */}
      <LeaveItineraryModal {...leaveGuard.modalProps} />

      {/* ── ACTIVITY ACTION MENU MODAL (PHASE 5) ─────────────────────────── */}
      <ActivityActionMenuModal
        visible={actionMenuVisible}
        activityTitle={actionMenuAct?.title || ''}
        onClose={() => {
          setActionMenuVisible(false);
        }}
        onMoveSameDay={() => {
          setActionMenuVisible(false);
          setMoveSameDayVisible(true);
        }}
        onSwapAnotherDay={() => {
          setActionMenuVisible(false);
          setSwapAnotherDayVisible(true);
        }}
        onDeleteActivity={() => {
          setActionMenuVisible(false);
          setDeleteConfirmVisible(true);
        }}
      />

      {/* ── DELETE ACTIVITY CONFIRM MODAL (PHASE 5) ──────────────────────── */}
      <DeleteActivityConfirmModal
        visible={deleteConfirmVisible}
        activityTitle={actionMenuAct?.title || ''}
        isDeleting={isDeleting}
        onCancel={() => {
          setDeleteConfirmVisible(false);
          setActionMenuAct(null);
        }}
        onConfirmRemove={handleConfirmDelete}
      />

      {/* ── MOVE SAME DAY MODAL (PHASE 5) ─────────────────────────────────── */}
      <MoveSameDayModal
        visible={moveSameDayVisible}
        targetActivityId={actionMenuAct?.id || ''}
        activities={currentDayActsForMove}
        dayNumber={actionMenuAct?.day || 1}
        isMoving={isMoving}
        onClose={() => {
          setMoveSameDayVisible(false);
          setActionMenuAct(null);
        }}
        onConfirmMove={handleConfirmMoveSameDay}
      />

      {/* ── SWAP ANOTHER DAY MODAL (PHASE 5) ─────────────────────────────── */}
      <SwapAnotherDayModal
        visible={swapAnotherDayVisible}
        activityTitle={actionMenuAct?.title || ''}
        currentDayNumber={actionMenuAct?.day || 1}
        allDays={allDaysForSwap}
        isSwapping={isSwapping}
        onClose={() => {
          setSwapAnotherDayVisible(false);
          setActionMenuAct(null);
        }}
        onConfirmSwap={handleConfirmSwapAnotherDay}
      />

      ${undoBannerMarker}`;

if (content.includes(undoBannerMarker)) {
  content = content.replace(undoBannerMarker, modalsBlock);
} else {
  console.error('Could not find undoBannerMarker');
  process.exit(1);
}

// 4. Styles: add threeDotCardBtn, addPlaceBtn, addPlaceBtnText
const stylesMarker = 'askAiCardBtnText: {';
const styleEndMarker = '},';
const styleIdx = content.indexOf(stylesMarker);
if (styleIdx !== -1) {
  const endStyleIdx = content.indexOf(styleEndMarker, styleIdx) + styleEndMarker.length;
  const newStyles = `
  threeDotCardBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPlaceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  addPlaceBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },`;
  content = content.slice(0, endStyleIdx) + newStyles + content.slice(endStyleIdx);
}

fs.writeFileSync(filePath, content, 'utf8');
console.log('Successfully updated draft-preview.tsx');
