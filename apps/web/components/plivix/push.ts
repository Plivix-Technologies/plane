/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import useSWR from "swr";
import { plivixService } from "@/services/plivix.service";

export type TPushState =
  /** This browser can't show notifications. On an iPhone, only the installed app can. */
  | "unsupported"
  /** The person said no, and only the settings of the browser can change that. */
  | "blocked"
  | "off"
  | "on";

const isSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

const getSubscription = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();

const readState = async (): Promise<TPushState> => {
  if (!isSupported()) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  return Notification.permission === "granted" && (await getSubscription()) ? "on" : "off";
};

const start = async () => {
  // Safari only asks when this is the first thing after the tap
  if ((await Notification.requestPermission()) !== "granted") return;
  const registration = await navigator.serviceWorker.ready;
  const { public_key } = await plivixService.pushKey();
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: public_key,
  });
  const { endpoint, keys } = subscription.toJSON();
  try {
    await plivixService.addPushDevice({
      endpoint: endpoint ?? "",
      p256dh: keys?.p256dh ?? "",
      auth: keys?.auth ?? "",
    });
  } catch (error) {
    await subscription.unsubscribe();
    throw error;
  }
};

/** Also called when a person signs out, so a shared device never shows their notifications. */
export const stopPush = async () => {
  if (!isSupported()) return;
  const subscription = await getSubscription();
  if (!subscription) return;
  await Promise.allSettled([plivixService.removePushDevice(subscription.endpoint), subscription.unsubscribe()]);
};

/** The notifications of this one device. */
export const usePush = () => {
  const { data: state, mutate } = useSWR("PLIVIX_PUSH_STATE", readState);
  const setIsOn = async (isOn: boolean) => {
    try {
      await (isOn ? start() : stopPush());
    } finally {
      await mutate();
    }
  };
  return { state, setIsOn } as const;
};
