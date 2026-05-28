import React, { useMemo, useState, useEffect, useCallback } from 'react';
import { Text } from '@/components/ui/text';
import { View } from '@/components/ui/view';
import { ScrollView } from '@/components/ui/scroll-view';
import { Button } from '@/components/ui/button';
import { useColor } from '@/hooks/useColor';
import { useBottomTabOverflow } from '@/hooks/useBottomTabOverflow';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/components/ui/toast';
import * as Haptics from 'expo-haptics';
import {
  AwakeningTabHeader,
  CreateNightView,
  TonightView,
  diffMinutesAcrossMidnight,
  type AwakeningRoute,
  type AwakeningSchedule,
} from '@/components/builtComponents/awakening';
import { createNight, updateNight, deleteNight, getTodayNight } from '@/backend/awakening/awakening';
import { SLEEP_DURATION, buildDefaultTimes, addMinutes } from '@/backend/awakening/helperFunctions';

const ROUTES: AwakeningRoute[] = [
  { key: 'create', title: 'Create Night' },
  { key: 'tonight', title: 'Tonight' },
];

type FormState = { bedtime: Date; wakeTime: Date; windowMinutes: number };

const useAwakeningForm = (initialState?: Partial<FormState>) => {
  const defaults = useMemo(buildDefaultTimes, []);
  const [state, setState] = useState<FormState>({
    bedtime: initialState?.bedtime ?? defaults.bedtime,
    wakeTime: initialState?.wakeTime ?? defaults.wake,
    windowMinutes: initialState?.windowMinutes ?? defaults.windowMinutes,
  });

  const error = useMemo(() => {
    const minutes = diffMinutesAcrossMidnight(state.bedtime, state.wakeTime);
    return minutes < SLEEP_DURATION.MIN_MINUTES || minutes > SLEEP_DURATION.MAX_MINUTES
      ? `Sleep duration must be between ${SLEEP_DURATION.MIN_HOURS}h and ${SLEEP_DURATION.MAX_HOURS}h.`
      : null;
  }, [state.bedtime, state.wakeTime]);

  const setBedtime = (bedtime: Date) => {
    const prevDuration = diffMinutesAcrossMidnight(state.bedtime, state.wakeTime);
    setState({ ...state, bedtime, wakeTime: addMinutes(bedtime, prevDuration) });
  };

  return {
    state,
    error,
    setBedtime,
    setWakeTime: (wakeTime: Date) => setState({ ...state, wakeTime }),
    setWindowMinutes: (windowMinutes: number) => setState({ ...state, windowMinutes }),
    reset: (initial?: Partial<FormState>) => setState({
      bedtime: initial?.bedtime ?? defaults.bedtime,
      wakeTime: initial?.wakeTime ?? defaults.wake,
      windowMinutes: initial?.windowMinutes ?? defaults.windowMinutes,
    }),
  };
};


export default function Awakening() {
  const { user } = useAuth();
  const { success: showSuccessToast, error: showErrorToast } = useToast();
  const tabOverflow = useBottomTabOverflow();
  const backgroundColor = useColor('background');
  const [index, setIndex] = useState(0);
  const [schedule, setSchedule] = useState<AwakeningSchedule | null>(null);
  const [nightId, setNightId] = useState<number | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isFetching, setIsFetching] = useState(true);

  const createForm = useAwakeningForm();
  const editForm = useAwakeningForm(schedule ?? undefined);
  const activeKey = ROUTES[index]?.key;

  const fetchTodayNight = useCallback(async () => {
    if (!user?.id) return;
    setIsFetching(true);
    try {
      const { data, error } = await getTodayNight(user.id);
      if (error) showErrorToast('Failed to load', error);
      else if (data) {
        setSchedule({ bedtime: data.bedtime, wakeTime: data.wakeTime, windowMinutes: data.windowMinutes });
        setNightId(data.nightId);
        setIndex(1);
      }
    } catch { showErrorToast('Error', 'Failed to load schedule'); }
    finally { setIsFetching(false); }
  }, [user?.id]);

  useEffect(() => { fetchTodayNight(); }, [fetchTodayNight]);

  const handleConfirmSchedule = async () => {
    if (!user?.id || createForm.error || isLoading) return;
    
    setIsLoading(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      const { success, nightId: newNightId, error } = await createNight(user.id, {
        bedtime: createForm.state.bedtime,
        wakeTime: createForm.state.wakeTime,
        windowMinutes: createForm.state.windowMinutes,
      });

      if (error) {
        showErrorToast('Failed to create night', error);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      } else if (success && newNightId) {
        setSchedule({
          bedtime: createForm.state.bedtime,
          wakeTime: createForm.state.wakeTime,
          windowMinutes: createForm.state.windowMinutes,
        });
        setNightId(newNightId);
        setIndex(1);
        showSuccessToast('Night created', 'Your sleep schedule has been set');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch (error) {
      showErrorToast('Error', error instanceof Error ? error.message : 'Failed to create night');
    } finally { setIsLoading(false); }
  };

  const handleSaveEdit = async () => {
    if (!user?.id || !nightId || !editForm.error && !schedule) return;
    
    setIsLoading(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      const { success, error } = await updateNight(user.id, nightId, {
        bedtime: editForm.state.bedtime,
        wakeTime: editForm.state.wakeTime,
        windowMinutes: editForm.state.windowMinutes,
      });

      if (error) {
        showErrorToast('Failed to update', error);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      } else if (success) {
        setSchedule({
          bedtime: editForm.state.bedtime,
          wakeTime: editForm.state.wakeTime,
          windowMinutes: editForm.state.windowMinutes,
        });
        setIsEditing(false);
        showSuccessToast('Night updated', 'Your schedule has been updated');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch (error) {
      showErrorToast('Error', error instanceof Error ? error.message : 'Failed to update night');
    } finally { setIsLoading(false); }
  };

  const handleDeleteNight = async () => {
    if (!user?.id || !nightId || isLoading) return;
    
    setIsLoading(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      const { success, error } = await deleteNight(user.id, nightId);

      if (error) {
        showErrorToast('Failed to delete', error);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      } else if (success) {
        setSchedule(null);
        setNightId(null);
        setIsEditing(false);
        setIndex(0);
        showSuccessToast('Night deleted', 'Your schedule has been removed');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch (error) {
      showErrorToast('Error', error instanceof Error ? error.message : 'Failed to delete night');
    } finally { setIsLoading(false); }
  };

  const enterEdit = () => { if (schedule) { editForm.reset(schedule); setIsEditing(true); } };
  const discardEdit = () => { if (schedule) { editForm.reset(schedule); setIsEditing(false); } };
  const handleGoToCreate = () => { setIsEditing(false); setIndex(0); };

  return (
    <View style={{ flex: 1, backgroundColor }}>
      <View style={{ paddingTop: 80, paddingHorizontal: 20, paddingBottom: 14 }}>
        <Text variant="heading" style={{ fontWeight: '800', paddingBottom: 8 }}>Awakening</Text>
        <AwakeningTabHeader index={index} routes={ROUTES} onIndexChange={setIndex} />
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: activeKey === 'create' ? Math.max(20, tabOverflow) + 140 : Math.max(20, tabOverflow) + 32,
          gap: 16,
        }}
        showsVerticalScrollIndicator={false}
      >
        {isFetching ? (
          <View style={{ paddingVertical: 40, alignItems: 'center' }}>
            <Text variant="body" style={{ opacity: 0.6 }}>Loading...</Text>
          </View>
        ) : activeKey === 'create' ? (
          <CreateNightView
            sleepTime={createForm.state.bedtime}
            wakeTime={createForm.state.wakeTime}
            windowMinutes={createForm.state.windowMinutes}
            onSleepTimeChange={createForm.setBedtime}
            onWakeTimeChange={createForm.setWakeTime}
            onWindowMinutesChange={createForm.setWindowMinutes}
            durationError={createForm.error}
            hasSchedule={!!schedule}
            onGoToTonight={() => setIndex(1)}
          />
        ) : (
          <TonightView
            hasSchedule={!!schedule}
            onGoToCreate={handleGoToCreate}
            onDeleteNight={handleDeleteNight}
            bedtime={schedule?.bedtime}
            wakeTime={schedule?.wakeTime}
            windowMinutes={schedule?.windowMinutes}
            summaryCardProps={schedule ? {
              bedtime: schedule.bedtime,
              wakeTime: schedule.wakeTime,
              windowMinutes: schedule.windowMinutes,
              isEditing,
              editBedtime: editForm.state.bedtime,
              editWakeTime: editForm.state.wakeTime,
              editWindowMinutes: editForm.state.windowMinutes,
              onEditPress: enterEdit,
              onSavePress: handleSaveEdit,
              onDiscardPress: discardEdit,
              onEditBedtimeChange: editForm.setBedtime,
              onEditWakeTimeChange: editForm.setWakeTime,
              onEditWindowMinutesChange: editForm.setWindowMinutes,
              durationError: editForm.error,
            } : undefined}
          />
        )}
      </ScrollView>

      {activeKey === 'create' && !schedule && (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 12, paddingBottom: Math.max(20, tabOverflow) + 12, backgroundColor }}>
          <Button onPress={handleConfirmSchedule} disabled={!!createForm.error || isLoading} style={{ width: '100%' }}>
            <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>{isLoading ? 'Creating...' : 'Confirm Schedule'}</Text>
          </Button>
        </View>
      )}
    </View>
  );
}
