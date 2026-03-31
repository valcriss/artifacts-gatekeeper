export const isDemoLoginEnabled = (
  envValue: string | boolean | undefined,
  isDev: boolean
) => {
  if (!isDev) return false;
  return envValue === true || envValue === "true";
};
