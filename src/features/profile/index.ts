export type {
  AnalyzerManagedUser,
  AuthAccessLogEntry,
  BiometricChallengeResponse,
  BiometricLivenessSample,
  BiometricThresholdsConfig,
  BiometricVerifyResult,
  TrustedDevice,
  VoiceFeaturesSample,
} from "./types/profile.types";

export {
  averageFaceDescriptors,
  createSpeechRecognizer,
  createVoiceAnalyzer,
  detectFaceFrame,
  getBiometricDeviceToken,
  httpsUpgradeUrl,
  isBiometricSecureContext,
  loadFaceModels,
  openUserMedia,
  setBiometricDeviceToken,
  speakPrompt,
  stopUserMedia,
  type FaceDetectionFrame,
  type VoiceLiveFrame,
} from "./services/biometrics";

export {
  PROFILE_DEVICES_KEY,
  PROFILE_LOG_KEY,
  PROFILE_THRESHOLDS_KEY,
  PROFILE_USERS_KEY,
  profileService,
} from "./services/profile.service";

export { registerServiceWorker } from "./services/pwa";

export {
  useBiometricCapture,
  type BioStatus,
  type BiometricRecordingResult,
} from "./hooks/useBiometricCapture";

export {
  useAuthAccessLog,
  useBiometricThresholds,
  useManagedUsers,
  useProfileMutations,
  useTrustedDevices,
} from "./hooks/useProfile";

export { FaceView, VoiceScope, BiometricMeter } from "./components/BioCaptureWidgets";
export { BiometricEnrollCard } from "./components/BiometricEnrollCard";
export { AccountAndDevicesTab } from "./components/AccountAndDevicesTab";
export { SecurityAdminTab } from "./components/SecurityAdminTab";
export { InstallPromptBanner } from "./components/InstallPromptBanner";
export { default as ProfilePage } from "./pages/ProfilePage";
