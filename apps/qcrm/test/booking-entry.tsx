// The booking page on its own, for test/booking.test.ts: the real component, rendered by react-dom in a browser.
import { createRoot } from "react-dom/client";
import { Booking } from "../src/app/Booking.tsx";

const token = location.pathname.split("/").pop() ?? "";
createRoot(document.getElementById("root")!).render(<Booking token={token} />);
