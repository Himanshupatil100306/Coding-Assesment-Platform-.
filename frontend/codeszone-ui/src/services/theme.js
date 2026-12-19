// One theme for the whole website. The choice is saved in the browser, so it survives page changes and refreshes.
import { useSyncExternalStore } from "react";

const KEY = "cz-theme";
const listeners = new Set();

function readSaved() {
  try {
    return localStorage.getItem(KEY) === "light";
  } catch {
    return false;
  }
}

let light = readSaved();

const apply = () => {
  document.documentElement.dataset.theme = light ? "light" : "dark";
};
apply();

export function setLightMode(value) {
  light = value;
  try {
    localStorage.setItem(KEY, light ? "light" : "dark");
  } catch {
    // storage unavailable: the theme still works until the page is refreshed
  }
  apply();
  listeners.forEach((notify) => notify());
}

const subscribe = (notify) => {
  listeners.add(notify);
  return () => listeners.delete(notify);
};

export default function useLightMode() {
  return [useSyncExternalStore(subscribe, () => light), setLightMode];
}
