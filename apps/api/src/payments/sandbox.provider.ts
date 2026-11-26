import { randomUUID } from "node:crypto";
import {
  PaymentProvider,
  ProviderCapabilities,
  CreatePaymentInput,
  CreatePaymentResult,
  VerifiedEvent,
} from "./provider.interface";

/**
 * A TEST provider (PAYMENTS_PROVIDER=sandbox).
 *
 * It is explicitly NOT a real payment integration and moves NO real money. It
 * exists so the wallet/funding flows can be exercised end-to-end in development
 * and demos. Every amount is test money, clearly labelled as such in the UI.
 * The honest production default remains the NoneProvider.
 */
export class SandboxProvider implements PaymentProvider {
  capabilities(): ProviderCapabilities {
    return {
      configured: true,
      liveMoneyMovementEnabled: false,
      sandbox: true,
      provider: "sandbox",
      reason: "Test mode: wallet funding is simulated and moves no real money.",
    };
  }

  // Sandbox payments settle immediately and successfully.
  async createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult> {
    return { providerRef: `sbx_${randomUUID()}`, status: "PROCESSING" };
  }

  verifyWebhook(_rawBody: Buffer, _signature: string | undefined): VerifiedEvent {
    // No external webhooks in sandbox mode.
    throw new Error("Sandbox provider does not receive webhooks.");
  }

  async createPayout(input: CreatePaymentInput): Promise<CreatePaymentResult> {
    return { providerRef: `sbx_payout_${randomUUID()}`, status: "PROCESSING" };
  }

  async createRefund(input: CreatePaymentInput): Promise<CreatePaymentResult> {
    return { providerRef: `sbx_refund_${randomUUID()}`, status: "PROCESSING" };
  }
}
