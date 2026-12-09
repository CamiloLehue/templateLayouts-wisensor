import { afterEach, describe, expect, it, vi } from "vitest";
import { analyzerHttp } from "@/services/analyzerHttp";
import {
  getTrustedDeviceToken,
  profileService,
  setTrustedDeviceToken,
} from "../services/profile.service";

describe("profileService & trusted device token helper", () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("reads and writes trusted device token in localStorage", () => {
    expect(getTrustedDeviceToken()).toBeNull();
    setTrustedDeviceToken("dev-tok-123");
    expect(getTrustedDeviceToken()).toBe("dev-tok-123");
    setTrustedDeviceToken(null);
    expect(getTrustedDeviceToken()).toBeNull();
  });

  it("calls analyzer auth profile, password, devices, and admin endpoints without biometrics", async () => {
    const getSpy = vi.spyOn(analyzerHttp, "get").mockResolvedValue({} as never);
    const postSpy = vi.spyOn(analyzerHttp, "post").mockResolvedValue({} as never);
    const putSpy = vi.spyOn(analyzerHttp, "put").mockResolvedValue({} as never);
    const delSpy = vi.spyOn(analyzerHttp, "del").mockResolvedValue({} as never);

    await profileService.updateName("Javier");
    await profileService.changePassword("old", "new12345");
    await profileService.listDevices();
    await profileService.trustDevice("MacBook Pro");
    await profileService.revokeDevice("d1");
    await profileService.listUsers();
    await profileService.createUser({
      email: "a@b.cl",
      password: "secret",
      name: "Op",
      role: "operador",
    });
    await profileService.updateUser("u2", { role: "admin" });
    await profileService.getAuthLog();

    expect(putSpy).toHaveBeenCalledWith("/auth/me", { name: "Javier" });
    expect(postSpy).toHaveBeenCalledWith("/auth/password", {
      current: "old",
      new: "new12345",
    });
    expect(getSpy).toHaveBeenCalledWith("/auth/devices", undefined);
    expect(postSpy).toHaveBeenCalledWith("/auth/devices", { name: "MacBook Pro" });
    expect(delSpy).toHaveBeenCalledWith("/auth/devices/d1");
    expect(getSpy).toHaveBeenCalledWith("/auth/users", undefined);
    expect(postSpy).toHaveBeenCalledWith("/auth/users", {
      email: "a@b.cl",
      password: "secret",
      name: "Op",
      role: "operador",
    });
    expect(putSpy).toHaveBeenCalledWith("/auth/users/u2", { role: "admin" });
    expect(getSpy).toHaveBeenCalledWith("/auth/log", undefined);
    expect("enrollFace" in profileService).toBe(false);
    expect("enrollVoice" in profileService).toBe(false);
    expect("getThresholds" in profileService).toBe(false);
  });
});
