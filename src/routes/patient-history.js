// src/routes/patient-history.js
const express = require('express');
const router = express.Router();

module.exports = function createPatientHistoryRouter({ prisma, getTenantPrisma, authenticate }) {
  // ============================================================
  // GET /api/v2/patients/:id/statement
  //
  // A brand-new statement of account route, mounted at /api/v2
  // so it doesn't collide with any existing path.
  //
  // Returns: debits (charges), credits (payments), running balance.
  // This is what you show the patient and what the accountant
  // uses to reconcile.
  // ============================================================
  router.get('/patients/:id/statement', authenticate, async (req, res) => {
    try {
      const { id: patientId } = req.params;
      const db = req.db;

      const patient = await db.patient.findUnique({
        where: { id: patientId },
        select: {
          id: true, hospitalId: true, firstName: true, lastName: true,
          patientCategory: true, createdAt: true,
        },
      });
      if (!patient) return res.status(404).json({ error: 'Patient not found' });

      const [bills, meds, wallet] = await Promise.all([
        db.billingRecord.findMany({
          where: { patientId },
          orderBy: { createdAt: 'asc' },
        }),
        db.medicationTransaction.findMany({
          where: { patientId, transactionType: 'Dispensed' },
          include: { Medication: { select: { name: true } } },
          orderBy: { createdAt: 'asc' },
        }),
        db.patientWallet.findUnique({
          where: { patientId },
          include: {
            WalletTransaction: { orderBy: { createdAt: 'asc' } },
          },
        }),
      ]);

      const entries = [];

      // Charges from BillingRecord items
      for (const b of bills) {
        const items = Array.isArray(b.items) ? b.items : [];
        for (const it of items) {
          entries.push({
            date: b.createdAt,
            type: 'CHARGE',
            category: it.category || 'Service',
            description: it.name,
            debit: Number(it.amount) || 0,
            credit: 0,
            reference: b.invoiceNumber,
            status: it.status || b.status,
            paidAmount: Number(it.paidAmount) || 0,
          });
        }
      }

      // Charges from drug dispenses
      for (const m of meds) {
        entries.push({
          date: m.createdAt,
          type: 'CHARGE',
          category: 'Pharmacy',
          description: `Dispensed: ${m.quantity} × ${m.Medication?.name || 'Unknown'}`,
          debit: Number(m.totalPrice) || 0,
          credit: 0,
          reference: m.reference,
          status: 'Charged',
        });
      }

      // Credits from wallet deposits / refunds
      if (wallet?.WalletTransaction) {
        for (const t of wallet.WalletTransaction) {
          if (t.transactionType === 'Deposit' || t.transactionType === 'Refund') {
            entries.push({
              date: t.createdAt,
              type: 'CREDIT',
              category: t.transactionType,
              description: t.description || `${t.transactionType} to wallet`,
              debit: 0,
              credit: Number(t.amount) || 0,
              reference: t.reference,
              status: t.status,
            });
          }
        }
      }

      entries.sort((a, b) => new Date(a.date) - new Date(b.date));

      let running = 0;
      let totalCharges = 0;
      let totalCredits = 0;
      for (const e of entries) {
        running += (e.debit || 0) - (e.credit || 0);
        totalCharges += e.debit || 0;
        totalCredits += e.credit || 0;
        e.runningBalance = running;
      }

      res.json({
        summary: {
          patient: {
            id: patient.id,
            hospitalId: patient.hospitalId,
            name: `${patient.firstName} ${patient.lastName}`,
            category: patient.patientCategory,
          },
          totals: {
            totalCharges,
            totalCredits,
            outstandingBalance: running,
            walletBalance: wallet?.balance || 0,
          },
          entryCount: entries.length,
        },
        entries,
      });
    } catch (error) {
      console.error('[statement] error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  return router;
};