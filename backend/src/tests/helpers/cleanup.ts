import type { Model } from "mongoose";

import { TEST_MARKER } from "./testData";

type TrackedRecord = {
  model: Model<unknown>;
  id: unknown;
  marker: string;
};

type RelatedRecord = {
  model: Model<unknown>;
  filter: Record<string, unknown>;
  marker: string;
};

export const provesTestOwnership = (value: unknown, marker: string): boolean =>
  marker.startsWith(TEST_MARKER) && JSON.stringify(value).includes(TEST_MARKER);

export class TestCleanupRegistry {
  private readonly records: TrackedRecord[] = [];
  private readonly related: RelatedRecord[] = [];
  private readonly ownedIds = new Set<string>();

  track<T extends { _id: unknown }>(model: Model<unknown>, value: T, marker: string): T {
    if (!provesTestOwnership(value, marker)) {
      throw new Error("Refusing to track a fixture without TEST_AUTO_ ownership proof.");
    }
    this.records.push({ model, id: value._id, marker });
    this.ownedIds.add(String(value._id));
    return value;
  }

  trackRelated(model: Model<unknown>, filter: Record<string, unknown>, marker: string): void {
    const serializedFilter = JSON.stringify(filter);
    const referencesOwnedFixture = [...this.ownedIds].some((id) =>
      serializedFilter.includes(id),
    );
    if (
      !marker.startsWith(TEST_MARKER) ||
      Object.keys(filter).length === 0 ||
      (!serializedFilter.toUpperCase().includes(TEST_MARKER) && !referencesOwnedFixture)
    ) {
      throw new Error("Refusing to track an unscoped related cleanup.");
    }
    this.related.push({ model, filter, marker });
  }

  async cleanup(): Promise<void> {
    while (this.related.length) {
      const item = this.related.pop();
      if (item?.marker.startsWith(TEST_MARKER)) {
        await item.model.deleteMany(item.filter);
      }
    }
    while (this.records.length) {
      const item = this.records.pop();
      if (item?.marker.startsWith(TEST_MARKER)) {
        await item.model.deleteOne({ _id: item.id });
      }
    }
  }
}

export const createCleanupRegistry = (): TestCleanupRegistry =>
  new TestCleanupRegistry();



