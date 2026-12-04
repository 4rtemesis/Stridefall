import { Platform } from 'react-native';
import {
  aggregateRecord,
  getGrantedPermissions,
  getSdkStatus,
  initialize,
  requestPermission,
  SdkAvailabilityStatus,
} from 'react-native-health-connect';
import type { StepProvider } from './provider';

const stepsPermission = { accessType: 'read', recordType: 'Steps' } as const;

export const healthConnect: StepProvider = {
  id: 'health-connect',
  async connect(requestAccess) {
    if (Platform.OS !== 'android') return 'unavailable';
    const status = await getSdkStatus();
    if (status === SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) {
      return 'update-required';
    }
    if (status !== SdkAvailabilityStatus.SDK_AVAILABLE || !(await initialize())) {
      return 'unavailable';
    }

    // Read the actual grant again after the permission activity returns.
    const hasAccess = async () =>
      (await getGrantedPermissions()).some(
        (permission) => permission.accessType === 'read' && permission.recordType === 'Steps',
      );
    if (await hasAccess()) return 'connected';
    if (requestAccess) {
      await requestPermission([stepsPermission]);
      if (await hasAccess()) return 'connected';
    }
    return 'permission-required';
  },
  async countSteps(start, end) {
    const result = await aggregateRecord({
      recordType: 'Steps',
      timeRangeFilter: {
        operator: 'between',
        startTime: new Date(start).toISOString(),
        endTime: new Date(end).toISOString(),
      },
      // Leave data origins unrestricted so Health Connect deduplicates across sources.
    });
    return result.COUNT_TOTAL;
  },
};
