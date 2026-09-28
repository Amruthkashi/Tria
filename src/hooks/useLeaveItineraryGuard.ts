import { useState, useEffect, useCallback } from 'react';
import { BackHandler } from 'react-native';
import { useRouter } from 'expo-router';

export interface UseLeaveItineraryGuardProps {
  onSave?: () => Promise<void> | void;
  onSaveAndExit?: () => Promise<void> | void;
  onDiscardAndExit?: () => void;
}

/**
 * Reusable guard protecting both Header Back and Android Hardware Back.
 * Always prompts the user with "Leave Itinerary?" warning before navigating away.
 */
export function useLeaveItineraryGuard({ onSave, onSaveAndExit, onDiscardAndExit }: UseLeaveItineraryGuardProps = {}) {
  const router = useRouter();
  const [leaveModalVisible, setLeaveModalVisible] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Intercept Android hardware back button
  useEffect(() => {
    const onHardwareBack = () => {
      setLeaveModalVisible(true);
      return true; // prevent default back action
    };

    const subscription = BackHandler.addEventListener('hardwareBackPress', onHardwareBack);
    return () => subscription.remove();
  }, []);

  // Header Back trigger
  const handleHeaderBack = useCallback(() => {
    setLeaveModalVisible(true);
  }, []);

  const handleKeepEditing = useCallback(() => {
    setLeaveModalVisible(false);
  }, []);

  const handleSaveAndExitInternal = useCallback(async () => {
    try {
      setIsSaving(true);
      if (onSaveAndExit) {
        await onSaveAndExit();
      } else if (onSave) {
        await onSave();
      }
    } catch (err) {
      console.warn('Failed to save before leaving:', err);
    } finally {
      setIsSaving(false);
      setLeaveModalVisible(false);
      router.back();
    }
  }, [onSave, onSaveAndExit, router]);

  const handleDiscardAndExitInternal = useCallback(() => {
    setLeaveModalVisible(false);
    if (onDiscardAndExit) {
      onDiscardAndExit();
    }
    router.back();
  }, [onDiscardAndExit, router]);

  return {
    leaveModalVisible,
    isSaving,
    handleHeaderBack,
    handleKeepEditing,
    handleSaveAndExit: handleSaveAndExitInternal,
    handleDiscardAndExit: handleDiscardAndExitInternal,
    modalProps: {
      visible: leaveModalVisible,
      isSaving,
      onKeepEditing: handleKeepEditing,
      onSaveAndExit: handleSaveAndExitInternal,
      onDiscardAndExit: handleDiscardAndExitInternal,
    },
  };
}
