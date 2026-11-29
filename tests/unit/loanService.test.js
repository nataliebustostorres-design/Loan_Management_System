import { beforeEach, describe, expect, it, vi } from "vitest";

import { ForbiddenError } from "../../src/server/utils/errors.js";

const mocks = vi.hoisted(() => ({
    transaction: {
        commit: vi.fn(),
        rollback: vi.fn(),
    },
    connection: {
        transaction: vi.fn(),
    },
    Loan: {
        findAll: vi.fn(),
        findOne: vi.fn(),
        create: vi.fn(),
    },
    LoanCollateral: {
        destroy: vi.fn(),
        bulkCreate: vi.fn(),
    },
    LoanGuarantor: {
        destroy: vi.fn(),
        findByPk: vi.fn(),
        bulkCreate: vi.fn(),
    },
    LoanInstallment: {
        findAll: vi.fn(),
        destroy: vi.fn(),
        bulkCreate: vi.fn(),
    },
    LoanInterestPayment: {
        findOne: vi.fn(),
        create: vi.fn(),
    },
    LoanPayment: {},
    InstallmentPayment: {
        count: vi.fn(),
    },
    Stakeholder: {
        create: vi.fn(),
        findByPk: vi.fn(),
    },
}));

vi.mock("../../src/server/config/connection.js", () => ({
    default: mocks.connection,
}));
vi.mock("../../src/server/models/Loan.js", () => ({ default: mocks.Loan }));
vi.mock("../../src/server/models/LoanCollateral.js", () => ({
    default: mocks.LoanCollateral,
}));
vi.mock("../../src/server/models/LoanGuarantor.js", () => ({
    default: mocks.LoanGuarantor,
}));
vi.mock("../../src/server/models/LoanInstallment.js", () => ({
    default: mocks.LoanInstallment,
}));
vi.mock("../../src/server/models/LoanInterestPayment.js", () => ({
    default: mocks.LoanInterestPayment,
}));
vi.mock("../../src/server/models/LoanPayment.js", () => ({
    default: mocks.LoanPayment,
}));
vi.mock("../../src/server/models/InstallmentPayment.js", () => ({
    default: mocks.InstallmentPayment,
}));
vi.mock("../../src/server/models/Stakeholder.js", () => ({
    default: mocks.Stakeholder,
}));

import {
    createLoan,
    getAllLoans,
    getLoanById,
    loanScope,
    updateLoan,
} from "../../src/server/services/loanService.js";

const lender = { user_id: 1, role_name: "lender", stakeholder_id: 7 };
const admin = { user_id: 2, role_name: "admin", stakeholder_id: null };

function validCreateData(overrides = {}) {
    return {
        lender_id: 7,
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

function inlineCustomer() {
    return {
        first_name: "Jane",
        last_name: "Doe",
        national_id: "N-123",
        marital_status: "single",
        occupation: "",
        date_of_birth: "1990-01-01",
    };
}

function dataWithInlineCustomer(overrides = {}) {
    const { customer_id, ...data } = validCreateData(overrides);
    return { ...data, customer: inlineCustomer() };
}

function currentLoan(overrides = {}) {
    return {
        loan_id: 12,
        lender_id: 7,
        customer_id: 2,
        loan_amount: 1000,
        interest_rate: 0,
        interest_payment_mode: "included",
        update: vi.fn(),
        ...overrides,
    };
}

beforeEach(() => {
    vi.resetAllMocks();

    mocks.transaction.commit.mockResolvedValue(undefined);
    mocks.transaction.rollback.mockResolvedValue(undefined);
    mocks.connection.transaction.mockImplementation(async (callback) => {
        try {
            const result = await callback(mocks.transaction);
            await mocks.transaction.commit();
            return result;
        } catch (error) {
            await mocks.transaction.rollback();
            throw error;
        }
    });

    mocks.Loan.findAll.mockResolvedValue([]);
    mocks.Loan.findOne.mockResolvedValue(null);
    mocks.Loan.create.mockResolvedValue({ loan_id: 44 });
    mocks.LoanCollateral.destroy.mockResolvedValue(1);
    mocks.LoanCollateral.bulkCreate.mockResolvedValue([]);
    mocks.LoanGuarantor.destroy.mockResolvedValue(1);
    mocks.LoanGuarantor.findByPk.mockResolvedValue({ stakeholder_id: 3 });
    mocks.LoanGuarantor.bulkCreate.mockResolvedValue([]);
    mocks.LoanInstallment.findAll.mockResolvedValue([]);
    mocks.LoanInstallment.destroy.mockResolvedValue(1);
    mocks.LoanInstallment.bulkCreate.mockResolvedValue([]);
    mocks.LoanInterestPayment.findOne.mockResolvedValue(null);
    mocks.LoanInterestPayment.create.mockResolvedValue({});
    mocks.InstallmentPayment.count.mockResolvedValue(0);
    mocks.Stakeholder.create.mockResolvedValue({ stakeholder_id: 22 });
    mocks.Stakeholder.findByPk.mockResolvedValue({ stakeholder_id: 3 });
});

describe("loanScope", () => {
    it("gives admins global access and lenders only their own loans", () => {
        expect(loanScope(admin)).toEqual({});
        expect(loanScope(lender)).toEqual({ lender_id: 7 });
    });

    it("rejects a lender without a linked stakeholder", () => {
        expect(() => loanScope({ role_name: "lender" })).toThrowError(
            ForbiddenError,
        );
    });
});

describe("loan reads", () => {
    it("scopes listings by lender and leaves admin listings unscoped", async () => {
        const rows = [{ loan_id: 12 }];
        mocks.Loan.findAll.mockResolvedValue(rows);

        await expect(getAllLoans(lender)).resolves.toBe(rows);
        expect(mocks.Loan.findAll).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { lender_id: 7 },
                order: [["loan_id", "DESC"]],
            }),
        );

        await getAllLoans(admin);
        expect(mocks.Loan.findAll).toHaveBeenLastCalledWith(
            expect.objectContaining({ where: {} }),
        );
    });

    it("scopes a loan lookup and reports a missing loan as 404", async () => {
        const loan = { loan_id: 12 };
        mocks.Loan.findOne.mockResolvedValue(loan);

        await expect(getLoanById("12", lender)).resolves.toBe(loan);
        expect(mocks.Loan.findOne).toHaveBeenCalledWith(
            expect.objectContaining({ where: { loan_id: 12, lender_id: 7 } }),
        );

        mocks.Loan.findOne.mockResolvedValue(null);
        await expect(getLoanById(12, lender)).rejects.toMatchObject({
            name: "NotFoundError",
            message: "Loan not found",
            statusCode: 404,
        });
    });
});

describe("createLoan", () => {
    it("creates an existing-customer loan and its children in one transaction", async () => {
        const finalLoan = { loan_id: 44, lender_id: 7, customer_id: 2 };
        mocks.Loan.findOne.mockResolvedValue(finalLoan);

        await expect(createLoan(validCreateData(), lender)).resolves.toBe(
            finalLoan,
        );

        expect(mocks.connection.transaction).toHaveBeenCalledTimes(1);
        expect(mocks.transaction.commit).toHaveBeenCalledTimes(1);
        expect(mocks.Stakeholder.create).not.toHaveBeenCalled();
        expect(mocks.Loan.create).toHaveBeenCalledWith(
            expect.objectContaining({
                lender_id: 7,
                customer_id: 2,
                loan_amount: 1000,
            }),
            { transaction: mocks.transaction },
        );
        expect(mocks.LoanGuarantor.bulkCreate).toHaveBeenCalledWith(
            [{ loan_id: 44, guarantor_stakeholder_id: 3 }],
            { transaction: mocks.transaction },
        );
        expect(mocks.LoanInstallment.bulkCreate).toHaveBeenCalledWith(
            [
                {
                    installment_number: 1,
                    amount_due: 1000,
                    due_date: "2026-02-01",
                    loan_id: 44,
                    interest_rate: 0,
                    status: "pending",
                },
            ],
            { transaction: mocks.transaction },
        );
        expect(mocks.LoanCollateral.bulkCreate).toHaveBeenCalledWith(
            [{ description: "Car", estimated_value: 5000, loan_id: 44 }],
            { transaction: mocks.transaction },
        );
        expect(mocks.Loan.findOne).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { loan_id: 44, lender_id: 7 },
            }),
        );
    });

    it("creates an inline customer before the loan in the same transaction", async () => {
        mocks.Loan.findOne.mockResolvedValue({ loan_id: 44 });

        await createLoan(dataWithInlineCustomer(), lender);

        expect(mocks.Stakeholder.create).toHaveBeenCalledWith(
            {
                first_name: "Jane",
                last_name: "Doe",
                national_id: "N-123",
                marital_status: "single",
                occupation: null,
                date_of_birth: "1990-01-01",
            },
            { transaction: mocks.transaction },
        );
        expect(mocks.Loan.create).toHaveBeenCalledWith(
            expect.objectContaining({ customer_id: 22 }),
            { transaction: mocks.transaction },
        );
        expect(mocks.transaction.commit).toHaveBeenCalledTimes(1);
    });

    it("rolls back and maps a duplicate national ID to 409", async () => {
        const duplicate = Object.assign(new Error("duplicate"), {
            name: "SequelizeUniqueConstraintError",
            errors: [{ path: "national_id" }],
            fields: {},
        });
        mocks.Stakeholder.create.mockRejectedValueOnce(duplicate);

        await expect(
            createLoan(dataWithInlineCustomer(), lender),
        ).rejects.toMatchObject({
            name: "ConflictError",
            message: "A stakeholder with that national ID already exists",
            statusCode: 409,
        });

        expect(mocks.transaction.rollback).toHaveBeenCalledTimes(1);
        expect(mocks.transaction.commit).not.toHaveBeenCalled();
        expect(mocks.Loan.create).not.toHaveBeenCalled();
    });

    it("prevents a lender from choosing another lender", async () => {
        await expect(
            createLoan(validCreateData({ lender_id: 8 }), lender),
        ).rejects.toMatchObject({
            name: "ForbiddenError",
            message: "lender_id must match the authenticated lender",
            statusCode: 403,
        });

        expect(mocks.connection.transaction).not.toHaveBeenCalled();
    });
});

describe("updateLoan", () => {
    it("prevents a lender from reassigning the loan", async () => {
        mocks.Loan.findOne.mockResolvedValue(currentLoan());

        await expect(updateLoan(12, { lender_id: 8 }, lender)).rejects.toMatchObject(
            {
                name: "ForbiddenError",
                message: "lender_id cannot be changed by a lender",
                statusCode: 403,
            },
        );

        expect(mocks.connection.transaction).not.toHaveBeenCalled();
    });

    it("blocks financial changes on a loan with installment payments", async () => {
        const loan = currentLoan();
        mocks.Loan.findOne.mockResolvedValue(loan);
        mocks.LoanInstallment.findAll.mockResolvedValue([
            { installment_id: 1 },
        ]);
        mocks.InstallmentPayment.count.mockResolvedValue(1);

        await expect(
            updateLoan(
                12,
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
                lender,
            ),
        ).rejects.toMatchObject({
            name: "ConflictError",
            message: "A loan with payments can only update guarantors or collaterals",
            statusCode: 409,
        });

        expect(loan.update).not.toHaveBeenCalled();
        expect(mocks.transaction.rollback).toHaveBeenCalledTimes(1);
    });

    it("still allows an admin to reassign a loan with payments", async () => {
        const loan = currentLoan();
        mocks.Loan.findOne.mockResolvedValue(loan);
        mocks.LoanInstallment.findAll.mockResolvedValue([
            { installment_id: 1 },
        ]);
        mocks.InstallmentPayment.count.mockResolvedValue(1);

        await expect(updateLoan(12, { lender_id: 9 }, admin)).resolves.toBe(
            loan,
        );

        expect(loan.update).toHaveBeenCalledWith(
            { lender_id: 9 },
            { transaction: mocks.transaction },
        );
        expect(mocks.transaction.commit).toHaveBeenCalledTimes(1);
    });
});
