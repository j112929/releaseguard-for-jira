import { view, router, invoke } from "@forge/bridge";
import { mount } from "./App";
mount(
  async () => (await view.getContext()).moduleKey === "releaseguard-impact",
  invoke,
  (key) => void router.open("/browse/" + encodeURIComponent(key)),
);
