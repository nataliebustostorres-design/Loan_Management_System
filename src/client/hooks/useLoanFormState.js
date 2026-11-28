import { useCallback, useEffect, useState } from "react";

import { useAuth } from "@/client/contexts/AuthContext";
import {
  buildLoanPayload,
  EMPTY_COLLATERAL,
  EMPTY_CUSTOMER,
  EMPTY_GUARANTOR,
  EMPTY_LOAN_FORM,
  matchesStakeholderIdentity,
} from "@/client/utils/loanForm";
import { categorizeStakeholders } from "@/client/utils/stakeholderCategory";
import api from "@/lib/axiosService";

export function useLoanFormState() {
  const { user } = useAuth();
  const isAdmin = user?.Role?.role_name === "admin";

  const [form, setForm] = useState({ ...EMPTY_LOAN_FORM });
  const [guarantors, setGuarantors] = useState([{ ...EMPTY_GUARANTOR }]);
  const [collaterals, setCollaterals] = useState([{ ...EMPTY_COLLATERAL }]);
  const [stakeholders, setStakeholders] = useState([]);
  const [users, setUsers] = useState([]);
  const [customerMode, setCustomerMode] = useState("existing");
  const [newCustomer, setNewCustomer] = useState({ ...EMPTY_CUSTOMER });
  const [loadingStakeholders, setLoadingStakeholders] = useState(true);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;

    async function fetchStakeholders() {
      try {
        const [stakeholderResponse, userResponse] = await Promise.all([
          api.get("/stakeholders"),
          api.get("/users"),
        ]);
        if (active) {
          setStakeholders(
            Array.isArray(stakeholderResponse.data) ? stakeholderResponse.data : [],
          );
          setUsers(Array.isArray(userResponse.data) ? userResponse.data : []);
        }
      } catch (requestError) {
        if (active) {
          setError(
            requestError.response?.data?.error ||
              "Unable to load form data. Please try again.",
          );
        }
      } finally {
        if (active) setLoadingStakeholders(false);
      }
    }

    fetchStakeholders();
    return () => {
      active = false;
    };
  }, []);

  const setFormError = useCallback((message) => {
    setError(message);
  }, []);

  const clearPreview = useCallback(() => {
    setPreview(null);
  }, []);

  const applyInitialState = useCallback((initial) => {
    if (!initial) return;

    setForm({ ...EMPTY_LOAN_FORM, ...(initial.form || {}) });
    setCustomerMode("existing");
    setNewCustomer({ ...EMPTY_CUSTOMER });
    setGuarantors(
      initial.guarantors?.length
        ? initial.guarantors.map((row) => ({ ...EMPTY_GUARANTOR, ...row }))
        : [{ ...EMPTY_GUARANTOR }],
    );
    setCollaterals(
      initial.collaterals?.length
        ? initial.collaterals.map((row) => ({ ...EMPTY_COLLATERAL, ...row }))
        : [{ ...EMPTY_COLLATERAL }],
    );
    setPreview(null);
    setError("");
  }, []);

  const invalidatePreview = useCallback(() => {
    setPreview(null);
    setError("");
  }, []);

  const lenderId = isAdmin ? form.lender_id : user?.stakeholder_id;
  const categorizedStakeholders = categorizeStakeholders(stakeholders, users);
  const selectedCustomerId =
    form.customer_id === "" ||
    form.customer_id === null ||
    form.customer_id === undefined
      ? ""
      : String(form.customer_id);

  function getExcludedGuarantorIds(mode, customerId, customerValues) {
    if (mode === "existing") {
      return customerId === "" ? new Set() : new Set([customerId]);
    }

    return new Set(
      categorizedStakeholders
        .filter((stakeholder) =>
          matchesStakeholderIdentity(stakeholder, customerValues),
        )
        .map((stakeholder) => String(stakeholder.stakeholder_id)),
    );
  }

  const excludedGuarantorIds = getExcludedGuarantorIds(
    customerMode,
    selectedCustomerId,
    newCustomer,
  );
  const customerOptions = categorizedStakeholders.filter(
    (stakeholder) =>
      stakeholder.category === "customer" &&
      String(stakeholder.stakeholder_id) !== String(lenderId),
  );
  const guarantorOptions = categorizedStakeholders.filter(
    (stakeholder) =>
      stakeholder.category === "customer" &&
      !excludedGuarantorIds.has(String(stakeholder.stakeholder_id)),
  );
  const selectedCustomerUnlisted =
    !loadingStakeholders &&
    customerMode === "existing" &&
    selectedCustomerId !== "" &&
    !customerOptions.some(
      (stakeholder) => String(stakeholder.stakeholder_id) === selectedCustomerId,
    );
  const stakeholderPlaceholder = loadingStakeholders
    ? "Select a stakeholder"
    : stakeholders.length === 0
      ? "No stakeholders found"
      : "Select a stakeholder";
  const customerPlaceholder = loadingStakeholders
    ? "Select a customer"
    : customerOptions.length === 0
      ? "No customers found"
      : "Select a customer";
  const guarantorPlaceholder = loadingStakeholders
    ? "Select a guarantor"
    : guarantorOptions.length === 0
      ? "No eligible guarantors found"
      : "Select a guarantor";

  function removeExcludedGuarantors(excludedIds) {
    const nextGuarantors = guarantors.map((row) =>
      row.mode === "existing" &&
      row.stakeholder_id !== "" &&
      excludedIds.has(String(row.stakeholder_id))
        ? { ...row, stakeholder_id: "" }
        : row,
    );

    if (nextGuarantors.some((row, index) => row !== guarantors[index])) {
      setGuarantors(nextGuarantors);
      setError(
        "The selected customer cannot also be a guarantor. Choose another guarantor.",
      );
    }
  }

  function updateForm(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    invalidatePreview();

    if (field === "customer_id") {
      removeExcludedGuarantors(
        getExcludedGuarantorIds(customerMode, String(value), newCustomer),
      );
    }
  }

  function updateCustomerMode(value) {
    setCustomerMode(value);
    invalidatePreview();
    removeExcludedGuarantors(
      getExcludedGuarantorIds(value, selectedCustomerId, newCustomer),
    );
  }

  function updateNewCustomer(field, value) {
    const nextCustomer = { ...newCustomer, [field]: value };
    setNewCustomer(nextCustomer);
    invalidatePreview();

    if (customerMode === "new") {
      removeExcludedGuarantors(
        getExcludedGuarantorIds(customerMode, selectedCustomerId, nextCustomer),
      );
    }
  }

  function updateGuarantor(index, field, value) {
    setGuarantors((current) =>
      current.map((row, rowIndex) =>
        rowIndex === index ? { ...row, [field]: value } : row,
      ),
    );
    invalidatePreview();
  }

  function addGuarantor() {
    setGuarantors((current) => [...current, { ...EMPTY_GUARANTOR }]);
    invalidatePreview();
  }

  function removeGuarantor(index) {
    setGuarantors((current) =>
      current.filter((_, rowIndex) => rowIndex !== index),
    );
    invalidatePreview();
  }

  function updateCollateral(index, field, value) {
    setCollaterals((current) =>
      current.map((row, rowIndex) =>
        rowIndex === index ? { ...row, [field]: value } : row,
      ),
    );
    invalidatePreview();
  }

  function addCollateral() {
    setCollaterals((current) => [...current, { ...EMPTY_COLLATERAL }]);
    invalidatePreview();
  }

  function removeCollateral(index) {
    setCollaterals((current) =>
      current.filter((_, rowIndex) => rowIndex !== index),
    );
    invalidatePreview();
  }

  function buildCurrentPayload() {
    return buildLoanPayload({
      form,
      guarantors,
      collaterals,
      isAdmin,
      stakeholderId: user?.stakeholder_id,
      customerMode,
      newCustomer,
    });
  }

  function handlePreview(event) {
    event.preventDefault();
    setError("");

    try {
      const { schedule } = buildCurrentPayload();
      setPreview(schedule);
    } catch (validationError) {
      setPreview(null);
      setError(validationError.message || "Check the form and try again.");
    }
  }

  function backToEdit() {
    setPreview(null);
  }

  return {
    form,
    guarantors,
    collaterals,
    stakeholders,
    users,
    customerMode,
    newCustomer,
    loadingStakeholders,
    error,
    preview,
    submitting,
    isAdmin,
    user,
    lenderId,
    customerOptions,
    guarantorOptions,
    selectedCustomerUnlisted,
    stakeholderPlaceholder,
    customerPlaceholder,
    guarantorPlaceholder,
    setSubmitting,
    setFormError,
    clearPreview,
    applyInitialState,
    updateForm,
    updateCustomerMode,
    updateNewCustomer,
    updateGuarantor,
    addGuarantor,
    removeGuarantor,
    updateCollateral,
    addCollateral,
    removeCollateral,
    buildCurrentPayload,
    handlePreview,
    backToEdit,
  };
}
