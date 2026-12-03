import { Booking } from "../Booking.tsx";

// A booking link's public page (src/booking.ts). No app nav: the visitor is a lead, not a qCRM user.
export function Book({ token }: { token: string }) {
  return (
    <>
      <meta name="robots" content="noindex" />
      <Booking token={token} />
      <p className="muted book-foot">Bookings by qCRM</p>
    </>
  );
}
