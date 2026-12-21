export type Version<T> = { revision: string | null; state: T };
export type RevisionStore<T> = {
  read: () => Promise<Version<T>>;
  write: (revision: string | null, state: T) => Promise<boolean>;
};

export class RevisionConflictError extends Error {
  constructor() {
    super("The restaurant is busy. Refresh and try again.");
  }
}

export async function commitAgainstRevision<T, R>(store: RevisionStore<T>, apply: (state: T) => R, attempts = 6): Promise<R> {
  for (let attempt = 0; attempt < attempts; attempt++) {
    const { revision, state } = await store.read();
    const updated = structuredClone(state);
    const result = apply(updated);
    if (await store.write(revision, updated)) return result;
  }
  throw new RevisionConflictError();
}
