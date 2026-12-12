// src/services/billing.js
// ============================================================
// BILLING SERVICE
//
// Central place for every "add a charge to a patient's bill"
// operation. Called from lab orders, prescriptions, imaging,
// admissions, and the kiosk.
//
// Design:
//   • Takes `tx` (a Prisma transaction client) so callers control
//     atomicity. This means the CALLER decides whether the charge
//     is committed alongside the clinical record, or rolled back.
//   • Finds or creates the patient's active bill using the
//     PatientJourney anchor (or most recent Pending bill).
//   • Appends a line item with the exact shape the anomalies
//     endpoint expects: { name, category, amount, status,
//     paidAmount, paidAt, serviceType, serviceId }.
//   • Recomputes totalAmount, paidAmount, balance, status.
// ============================================================

async function getOrCreateActiveBill(tx, tenantId, patientId) {
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  // 1. Active journey with a bill from today
  let journey = await tx.patientJourney.findFirst({
    where: {
      patientId,
      tenantId,
      createdAt: { gte: todayStart },
      status: { in: ['REGISTERED', 'PENDING_BILLING', 'BILLING_CLEARED', 'CARD_PRINTED', 'SENT_TO_DESTINATION', 'COMPLETED'] },
      billingRecordId: { not: null },
    },
    orderBy: { createdAt: 'desc' },
    include: { BillingRecord: true },
  });

  if (journey?.BillingRecord) return journey.BillingRecord;

  // 2. Any Pending bill from today
  let bill = await tx.billingRecord.findFirst({
    where: {
      patientId,
      tenantId,
      createdAt: { gte: todayStart },
      status: { in: ['Pending', 'Partial'] },
    },
    orderBy: { createdAt: 'desc' },
  });
  if (bill) return bill;

  // 3. Walk-in: create a fresh bill
  const timestamp = Date.now().toString().slice(-6);
  const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
  bill = await tx.billingRecord.create({
    data: {
      tenantId,
      patientId,
      invoiceNumber: `INV-${new Date().getFullYear()}-${timestamp}-${random}`,
      description: `Walk-in charges — ${new Date().toLocaleDateString()}`,
      items: [],
      totalAmount: 0,
      paidAmount: 0,
      balance: 0,
      status: 'Pending',
      updatedAt: new Date(),
    },
  });
  return bill;
}

/**
 * Charge a patient for a service and (optionally) pay from wallet.
 *
 * @param {object} opts
 * @param {object} opts.tx          Prisma transaction client (REQUIRED)
 * @param {string} opts.tenantId
 * @param {string} opts.patientId
 * @param {string} opts.description Human label shown on the receipt
 * @param {string} opts.category    'Laboratory' | 'Pharmacy' | 'Imaging' | 'Ward' | 'Consultation'
 * @param {string} [opts.serviceType] Free-form tag e.g. 'lab', 'pharmacy', 'imaging'
 * @param {string} [opts.serviceId]   The clinical record's id (labOrder.id etc)
 * @param {number} opts.amount
 * @param {string} [opts.paymentMethod] 'wallet' | 'cash' | undefined (unpaid)
 * @param {string} opts.staffId     Who processed it
 * @returns {{ bill, lineItem, walletTransaction|null, walletBalance|null }}
 */
async function chargeForService(opts) {
  const {
    tx,
    tenantId,
    patientId,
    description,
    category,
    serviceType = null,
    serviceId = null,
    amount,
    paymentMethod = null,
    staffId,
  } = opts;

  if (!tenantId || !patientId || !amount || amount <= 0) {
    throw new Error('chargeForService: tenantId, patientId, and amount are required');
  }

  const bill = await getOrCreateActiveBill(tx, tenantId, patientId);

  // Load patient for category-based pricing check (already priced by caller)
  // and wallet for optional auto-debit
  const [patient, wallet] = await Promise.all([
    tx.patient.findUnique({
      where: { id: patientId },
      select: { patientCategory: true, firstName: true, lastName: true },
    }),
    tx.patientWallet.findUnique({ where: { patientId } }),
  ]);

  let walletTransaction = null;
  let walletBalanceAfter = wallet ? wallet.balance : null;
  let lineItemStatus = 'Pending';
  let paidNow = 0;

  if (paymentMethod === 'wallet') {
    if (!wallet) throw new Error('Patient has no wallet');
    if (wallet.balance < amount) {
      const err = new Error('Insufficient wallet balance');
      err.code = 'INSUFFICIENT_BALANCE';
      err.balance = wallet.balance;
      err.shortfall = amount - wallet.balance;
      throw err;
    }
    const balanceBefore = wallet.balance;
    walletBalanceAfter = balanceBefore - amount;

    await tx.patientWallet.update({
      where: { id: wallet.id },
      data: { balance: walletBalanceAfter, lastTransactionAt: new Date(), updatedAt: new Date() },
    });

    walletTransaction = await tx.walletTransaction.create({
      data: {
        tenantId,
        walletId: wallet.id,
        transactionType: 'Payment',
        amount,
        balanceBefore,
        balanceAfter: walletBalanceAfter,
        description,
        reference: `SVC-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`,
        status: 'Completed',
        category,
        serviceType,
        serviceId,
        billingRecordId: bill.id,
        paidToStaffId: staffId,
        paymentMethod: 'Wallet',
      },
    });

    lineItemStatus = 'Paid';
    paidNow = amount;
  } else if (paymentMethod === 'cash') {
    walletTransaction = await tx.walletTransaction.create({
      data: {
        tenantId,
        walletId: null,
        transactionType: 'Payment',
        amount,
        balanceBefore: 0,
        balanceAfter: 0,
        description: `${description} (Cash)`,
        reference: `CASH-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`,
        status: 'Completed',
        category,
        serviceType,
        serviceId,
        billingRecordId: bill.id,
        paidToStaffId: staffId,
        paymentMethod: 'Cash',
      },
    });
    lineItemStatus = 'Paid';
    paidNow = amount;
  }

  const lineItem = {
    name: description,
    category,
    amount: Number(amount),
    status: lineItemStatus,
    serviceType,
    serviceId,
    ...(paidNow > 0 && {
      paidAmount: paidNow,
      paidAt: new Date().toISOString(),
    }),
  };

  const existingItems = Array.isArray(bill.items) ? bill.items : [];
  const newTotal = Number(bill.totalAmount) + Number(amount);
  const newPaid = Number(bill.paidAmount) + paidNow;
  const newBalance = newTotal - newPaid;

  const updatedBill = await tx.billingRecord.update({
    where: { id: bill.id },
    data: {
      items: [...existingItems, lineItem],
      totalAmount: newTotal,
      paidAmount: newPaid,
      balance: newBalance,
      status: newBalance <= 0.01 ? 'Paid' : newPaid > 0 ? 'Partial' : 'Pending',
      ...(newBalance <= 0.01 && {
        paymentDate: new Date(),
        processedBy: staffId,
        receiptGenerated: true,
        receiptGeneratedAt: new Date(),
      }),
      updatedAt: new Date(),
    },
  });

  return {
    bill: updatedBill,
    lineItem,
    walletTransaction,
    walletBalance: walletBalanceAfter,
  };
}

module.exports = { chargeForService, getOrCreateActiveBill };