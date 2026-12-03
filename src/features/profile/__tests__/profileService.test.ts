import { afterEach, describe, expect, it, vi } from "vitest";
import { analyzerHttp } from "@/services/analyzerHttp";
import {
  getBiometricDeviceToken,
  setBiometricDeviceToken,
} from "../services/biometrics";
import { profileService } from "../services/profile.service";

describe("profileService & biometric token helper", () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("reads and writes device token in localStorage", () => {
    expect(getBiometricDeviceToken()).toBeNull();
    setBiometricDeviceToken("dev-tok-123");
    expect(getBiometricDeviceToken()).toBe("dev-tok-123");
    setBiometricDeviceToken(null);
    expect(getBiometricDeviceToken()).toBeNull();
  });

  it("calls analyzer auth profile, password, devices, biometrics, and admin endpoints", async () => {
    const getSpy = vi.spyOn(analyzerHttp, "get").mockResolvedValue({} as never);
    const postSpy = vi.spyOn(analyzerHttp, "post").mockResolvedValue({} as never);
    const putSpy = vi.spyOn(analyzerHttp, "put").mockResolvedValue({} as never);
    const delSpy = vi.spyOn(analyzerHttp, "del").mockResolvedValue({} as never);

    await profileService.updateName("Javier");
    await profileService.changePassword("old", "new12345");
    await profileService.listDevices();
    await profileService.trustDevice("MacBook Pro");
    await profileService.revokeDevice("d1");
    await profileService.newChallenge();
    await profileService.enrollFace([[0.1, 0.2]]);
    await profileService.enrollVoice([{ pitch_hz: 130, voiced_s: 2.1 }]);
    await profileService.verifySample([0.1], { pitch_hz: 130, voiced_s: 2.1 });
    await profileService.clearBiometrics({ face: true, voice: true });
    await profileService.listUsers();
    await profileService.createUser({
      email: "a@b.cl",
      password: "secret",
      name: "Op",
      role: "operador",
    });
    await profileService.updateUser("u2", { role: "admin" });
    await profileService.getAuthLog();
    await profileService.getThresholds();
    await profileService.saveThresholds({ face_max_dist: 0.45 });

    expect(putSpy).toHaveBeenCalledWith("/auth/me", { name: "Javier" });
    expect(postSpy).toHaveBeenCalledWith("/auth/password", {
      current: "old",
      new: "new12345",
    });
    expect(getSpy).toHaveBeenCalledWith("/auth/devices", undefined);
    expect(postSpy).toHaveBeenCalledWith("/auth/devices", { name: "MacBook Pro" });
    expect(delSpy).toHaveBeenCalledWith("/auth/devices/d1");
    expect(postSpy).toHaveBeenCalledWith("/auth/challenge");
    expect(postSpy).toHaveBeenCalledWith("/auth/enroll/face", {
      descriptors: [[0.1, 0.2]],
    });
    expect(postSpy).toHaveBeenCalledWith("/auth/enroll/voice", {
      samples: [{ pitch_hz: 130, voiced_s: 2.1 }],
    });
    expect(postSpy).toHaveBeenCalledWith("/auth/verify-sample", {
      descriptor: [0.1],
      voice: { pitch_hz: 130, voiced_s: 2.1 },
    });
    expect(postSpy).toHaveBeenCalledWith("/auth/clear-biometrics", {
      face: true,
      voice: true,
    });
    expect(getSpy).toHaveBeenCalledWith("/auth/users", undefined);
    expect(postSpy).toHaveBeenCalledWith("/auth/users", {
      email: "a@b.cl",
      password: "secret",
      name: "Op",
      role: "operador",
    });
    expect(putSpy).toHaveBeenCalledWith("/auth/users/u2", { role: "admin" });
    expect(getSpy).toHaveBeenCalledWith("/auth/log", undefined);
    expect(getSpy).toHaveBeenCalledWith("/auth/thresholds", undefined);
    expect(putSpy).toHaveBeenCalledWith("/auth/thresholds", { face_max_dist: 0.45 });
  });
});
