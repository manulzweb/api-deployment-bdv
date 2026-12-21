/** Request and login limits. Each can be changed with its environment variable. */
export const LOGIN_WINDOW_SECONDS = 900;

const read = (name: string, fallback: number): number =>
  Number(process.env[name]) || fallback;

export const loginLimits = () => ({
  failuresPerEmail: read('LOGIN_MAX_FAILURES_PER_EMAIL', 3),
  /** From here on, each attempt of the IP waits longer; it is not blocked. */
  failuresPerIpBeforeDelay: read('LOGIN_IP_FAILURES_BEFORE_DELAY', 30),
  requestsPerIp: read('LOGIN_MAX_REQUESTS_PER_IP', 300),
});

export const userRequestsPerMinute = (): number =>
  read('RATE_LIMIT_USER_PER_MINUTE', 120);
