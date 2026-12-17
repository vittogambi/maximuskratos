type Named = {
  name: string;
  catalogKey: string | null;
  incorporation: string;
  role: string;
};

export type VersionSide = { key: string; name: string };

export function incorporatedSides(activities: Named[]): VersionSide[] {
  return activities
    .filter((activity) => activity.incorporation === 'INCORPORATED' && activity.role !== 'metric')
    .map((activity) => ({ key: activity.catalogKey ?? activity.name, name: activity.name }));
}

export function versionContrast(local: VersionSide[], remote: VersionSide[]) {
  const localKeys = new Set(local.map((item) => item.key));
  const remoteKeys = new Set(remote.map((item) => item.key));
  return {
    localOnly: local.filter((item) => !remoteKeys.has(item.key)).map((item) => item.name),
    remoteOnly: remote.filter((item) => !localKeys.has(item.key)).map((item) => item.name),
    comparable: true as const,
  };
}
