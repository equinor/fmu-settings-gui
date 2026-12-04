import { useEffect, useState } from "react";

export function displayDateTime(datetime: string | Date): string {
  const parsedTimestamp =
    typeof datetime === "string" ? Date.parse(datetime) : datetime.getTime();
  if (parsedTimestamp) {
    const parsedDateTime = new Date(parsedTimestamp);

    return parsedDateTime.toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "medium",
    });
  } else {
    return "(unknown)";
  }
}

export function displayTimeUntil(timestamp: number, now: number): string {
  const secondsLeft = timestamp - now / 1000;

  if (secondsLeft <= 0) {
    return "now";
  }
  if (secondsLeft < 60) {
    return "in less than a minute";
  }

  return new Intl.RelativeTimeFormat("en").format(
    Math.round(secondsLeft / 60),
    "minute",
  );
}

export function useNow(intervalMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => {
      setNow(Date.now());
    }, intervalMs);

    return () => {
      clearInterval(interval);
    };
  }, [intervalMs]);

  return now;
}
