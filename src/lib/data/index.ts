/**
 * Fábrica do repositório: escolhe a implementação conforme a config.
 */

import { dataMode } from "@/lib/env";
import type { Repository } from "./repository";
import { MockRepository } from "./mock-repository";
import { SupabaseRepository } from "./supabase-repository";

let cached: Repository | null = null;

export function getRepository(): Repository {
  if (!cached) {
    cached = dataMode() === "supabase" ? new SupabaseRepository() : new MockRepository();
  }
  return cached;
}

export type {
  Repository,
  Category,
  CreateCategoryInput,
  UpdateCategoryInput,
  ExpenseFilters,
  CreateExpenseInput,
  CreateSettlementInput,
  Space,
  Member,
  CreateSpaceInput,
  AddMemberInput,
  UpdateMemberInput,
  MemberRole,
  AppUser,
  ContactMessage,
  RecurringTemplate,
  RecurringFrequency,
  RecurringValueType,
  RecurringStatus,
  CreateRecurringInput,
  UpdateRecurringInput,
  ImportBatch,
  CreateImportBatchInput,
  UpdateImportBatchInput,
  CreateExpensesResult,
  ImportTemplate,
  ImportReminder,
  ReminderFrequency,
  SpendingGoal,
  MerchantAlias,
  PlatformStats,
  SpaceSummary,
  Asset,
  CreateAssetInput,
  AssetTrade,
  CreateAssetTradeInput,
  StoredAssetSplit,
  StoredQuote,
  Income,
  CreateIncomeInput,
} from "./repository";
