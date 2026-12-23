/** The mark inherits the current film's accent, or the ink on a paper ticket. */
export function SeatMark() {
  return <span aria-hidden="true" className="seat-mark" />;
}

export function Brand() {
  return (
    <span role="img" aria-label="LastSeat" className="house-sign">
      <SeatMark />
      <span className="house-type" />
    </span>
  );
}
