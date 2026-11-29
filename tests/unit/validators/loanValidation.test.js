import { describe, expect, it } from "vitest";

import { ValidationError } from "../../../src/server/utils/errors.js";
import {
    buildCreateLoanPayload,
    buildPartialLoanPayload,
    parseLoanId,
} from "../../../src/server/utils/validators/loanValidation.js";

const currentLoan = {
    lender_id: 1,
    customer_id: 2,
    loan_amount: 1000,
    interest_rate: 0,
    interest_payment_mode: "included",
};

function validPayload(overrides = {}) {
    return {
        lender_id: 1,
        customer_id: 2,
        loan_amount: 1000,
        interest_rate: 0,
        interest_payment_mode: "included",
        disbursed_at: "2026-01-01T00:00:00Z",
        installments: [
            {
                installment_number: 1,
                amount_due: 1000,
                due_date: "2026-02-01",
            },
        ],
        guarantors: [{ stakeholder_id: 3 }],
        collaterals: [{ description: "Car", estimated_value: 5000 }],
        ...overrides,
    };
}

function expectValidationError(fn, message) {
    try {
        fn();
    } catch (error) {
        expect(error).toBeInstanceOf(ValidationError);
        expect(error.statusCode).toBe(400);

        if (message instanceof RegExp) {
            expect(error.message).toMatch(message);
        } else if (message !== undefined) {
            expect(error.message).toBe(message);
        }

        return;
    }

    throw new Error("Expected a ValidationError");
}

describe("parseLoanId", () => {
    it("accepts positive integer strings", () => {
        expect(parseLoanId("12")).toBe(12);
    });

    it("rejects zero and non-numeric values", () => {
        expectValidationError(() => parseLoanId(0));
        expectValidationError(() => parseLoanId("abc"));
    });
});

describe("buildCreateLoanPayload", () => {
    it("normalizes fields and sorts installments", () => {
        const payload = buildCreateLoanPayload(
            validPayload({
                loan_amount: "1000.50",
                installments: [
                    {
                        installment_number: 2,
                        amount_due: "500.25",
                        due_date: "2026-03-01",
                    },
                    {
                        installment_number: 1,
                        amount_due: "500.25",
                        due_date: "2026-02-01",
                    },
                ],
                collaterals: [
                    { description: " Car ", estimated_value: "5000.50" },
                ],
            }),
        );

        expect(payload.loan).toMatchObject({
            lender_id: 1,
            customer_id: 2,
            loan_amount: 1000.5,
            interest_rate: 0,
            interest_payment_mode: "included",
            disbursed_at: "2026-01-01T00:00:00.000Z",
        });
        expect(payload.installments).toEqual([
            {
                installment_number: 1,
                amount_due: 500.25,
                due_date: "2026-02-01",
            },
            {
                installment_number: 2,
                amount_due: 500.25,
                due_date: "2026-03-01",
            },
        ]);
        expect(payload.collaterals).toEqual([
            { description: "Car", estimated_value: 5000.5 },
        ]);
    });

    it("keeps separately charged interest out of installment totals", () => {
        const payload = buildCreateLoanPayload(
            validPayload({
                interest_rate: 10,
                interest_payment_mode: "separate",
            }),
        );

        expect(payload.loan.interest_rate).toBe(10);
        expect(payload.installments[0].amount_due).toBe(1000);
    });

    it("includes interest in installment totals when charged included", () => {
        const payload = buildCreateLoanPayload(
            validPayload({
                interest_rate: 10,
                installments: [
                    {
                        installment_number: 1,
                        amount_due: 1100,
                        due_date: "2026-02-01",
                    },
                ],
            }),
        );

        expect(payload.loan.interest_rate).toBe(10);
        expect(payload.installments[0].amount_due).toBe(1100);
    });

    it("requires exactly one customer reference", () => {
        const missingCustomer = validPayload();
        delete missingCustomer.customer_id;

        expectValidationError(
            () => buildCreateLoanPayload(missingCustomer),
            /Provide either customer_id or customer, not both/,
        );
        expectValidationError(
            () =>
                buildCreateLoanPayload(
                    validPayload({
                        customer: { first_name: "Jane", last_name: "Doe" },
                    }),
                ),
            /Provide either customer_id or customer, not both/,
        );
    });

    it("rejects installment totals that do not match the loan terms", () => {
        expectValidationError(
            () =>
                buildCreateLoanPayload(
                    validPayload({
                        installments: [
                            {
                                installment_number: 1,
                                amount_due: 999,
                                due_date: "2026-02-01",
                            },
                        ],
                    }),
                ),
            /installments total must equal 1000.00/,
        );
    });

    it("requires consecutive installment numbers starting at 1", () => {
        expectValidationError(
            () =>
                buildCreateLoanPayload(
                    validPayload({
                        installments: [
                            {
                                installment_number: 2,
                                amount_due: 1000,
                                due_date: "2026-02-01",
                            },
                        ],
                    }),
                ),
            /installment_number values must be consecutive starting at 1/,
        );
    });

    it("requires a positive rate when interest is separate", () => {
        expectValidationError(
            () =>
                buildCreateLoanPayload(
                    validPayload({
                        interest_payment_mode: "separate",
                    }),
                ),
            /interest_rate must be greater than 0 when interest_payment_mode is separate/,
        );
    });

    it("rejects duplicate guarantors", () => {
        expectValidationError(
            () =>
                buildCreateLoanPayload(
                    validPayload({
                        guarantors: [
                            { stakeholder_id: 3 },
                            { stakeholder_id: 3 },
                        ],
                    }),
                ),
            /guarantors must not contain duplicate stakeholders/,
        );
    });

    it("rejects a guarantor that mixes an ID with inline fields", () => {
        expectValidationError(
            () =>
                buildCreateLoanPayload(
                    validPayload({
                        guarantors: [
                            {
                                stakeholder_id: 3,
                                first_name: "Jane",
                                last_name: "Doe",
                            },
                        ],
                    }),
                ),
            /must contain either stakeholder_id or stakeholder fields, not both/,
        );
    });
});

describe("buildPartialLoanPayload", () => {
    it("rejects an inline customer and an empty body", () => {
        expectValidationError(
            () =>
                buildPartialLoanPayload(
                    {
                        customer: { first_name: "Jane", last_name: "Doe" },
                    },
                    currentLoan,
                ),
            /An inline customer is not accepted in PATCH/,
        );
        expectValidationError(
            () => buildPartialLoanPayload({}, currentLoan),
            "No fields to update",
        );
    });

    it("requires a replacement schedule when financial terms change", () => {
        expectValidationError(
            () => buildPartialLoanPayload({ loan_amount: 2000 }, currentLoan),
            /installments is required when loan_amount, interest_rate, or interest_payment_mode changes/,
        );
    });

    it("accepts a guarantor-only patch without recalculating terms", () => {
        const payload = buildPartialLoanPayload(
            { guarantors: [{ stakeholder_id: 4 }] },
            currentLoan,
        );

        expect(payload.loan).toEqual({});
        expect(payload.guarantors).toEqual([{ stakeholder_id: 4 }]);
        expect(payload.financialChanges).toBe(false);
    });

    it("recalculates terms when allowed financial fields and installments change", () => {
        const payload = buildPartialLoanPayload(
            {
                loan_amount: 2000,
                installments: [
                    {
                        installment_number: 1,
                        amount_due: 2000,
                        due_date: "2026-02-01",
                    },
                ],
            },
            currentLoan,
        );

        expect(payload.financialChanges).toBe(true);
        expect(payload.terms.loan_amount).toBe(2000);
        expect(payload.installments[0].amount_due).toBe(2000);
    });
});
