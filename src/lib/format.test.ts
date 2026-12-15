import { ago, agoShort, bytes, day, dur, months, pct, price, rate, size, uptime } from "./format.ts"
import { done, eq } from "./test.ts"

// three digits at most before the point; more places as the figure shrinks
eq(size(0), ["0", "B"], "zero bytes")
eq(size(999), ["999", "B"], "under a thousand stays in bytes")
eq(size(1536), ["1.50", "KB"], "1.5 KiB")
eq(size(12.5 * 1024 ** 2), ["12.5", "MB"], "two digits, one place")
eq(size(-1), ["—", ""], "negative is no figure")
eq(bytes(5e11, 1000), "500 GB", "a provider counting in 1000s")
eq(rate(2 * 1024 ** 2), "2.00 MB/s", "rate")
eq(rate(0), "0 B/s", "a rate of zero keeps its unit")
eq(pct(5e11, 0), 0, "an unlimited allowance stays empty even with usage")

// spans in words, singular where it is one
eq(ago(null), "—", "never seen")
eq(ago(1), "1 second", "one second")
eq(ago(40), "40 seconds", "seconds")
eq(ago(600), "10 minutes", "minutes")
eq(ago(3600), "60 minutes", "an hour reads in minutes until ninety")
eq(ago(5 * 3600), "5 hours", "hours")
eq(ago(3 * 86400), "3 days", "days")
eq(agoShort(40), "40s", "short seconds")
eq(agoShort(5 * 3600), "5h", "short hours")
eq(agoShort(null), "—", "short, never seen")
eq(dur(1), "1 minute", "one minute")
eq(dur(45), "45 minutes", "minutes")
eq(dur(130), "2h 10m", "hours and minutes")
eq(dur(120), "2h", "whole hours")
eq(dur(1500), "1d 1h", "days")
eq(uptime(30 * 86400 + 3600 * 5), "30d 5h", "uptime in days")

eq(months("monthly"), 1, "named cycle")
eq(months("60m"), 60, "cycle in months")
eq(months("once"), 0, "once")
eq(price(29.9, "CNY", "monthly"), "¥29.90 / month", "yuan a month")
eq(price(49.99, "USD", "yearly"), "US$49.99 / year", "dollars a year")
eq(price(150000, "KRW", "60m"), "₩150,000 / 5 years", "five years")
eq(price(18, "EUR", "semiannual"), "€18.00 / 6 months", "half a year")
eq(price(120, "USD", "once"), "US$120.00 once", "once")
eq(price(0, "CNY", "once"), "", "unpriced")

eq(day(new Date(2026, 11, 14, 9).getTime()), "Dec 14", "a day")

done("format")
