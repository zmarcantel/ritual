/** Whether people here count the hours to 12, with AM and PM. */
export const is12Hour = (): boolean =>
  new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions().hour12 === true;
