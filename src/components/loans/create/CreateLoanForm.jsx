import { Button } from "@/components/ui/button";
import { CardContent, CardFooter } from "@/components/ui/card";
import CollateralsFieldArray from "@/components/loans/create/CollateralsFieldArray";
import ErrorAlert from "@/components/loans/create/ErrorAlert";
import GuarantorsFieldArray from "@/components/loans/create/GuarantorsFieldArray";
import LoanDetailsFields from "@/components/loans/create/LoanDetailsFields";

export default function CreateLoanForm({
  error,
  form,
  guarantors,
  collaterals,
  stakeholders,
  loadingStakeholders,
  isAdmin,
  user,
  customerOptions,
  guarantorOptions,
  selectedCustomerUnlisted,
  stakeholderPlaceholder,
  customerPlaceholder,
  guarantorPlaceholder,
  customerMode,
  newCustomer,
  updateForm,
  updateCustomerMode,
  updateNewCustomer,
  updateGuarantor,
  addGuarantor,
  removeGuarantor,
  updateCollateral,
  addCollateral,
  removeCollateral,
  handlePreview,
  submitLabel = "Preview installments",
}) {
  return (
    <form onSubmit={handlePreview}>
      <CardContent className="space-y-6">
        <ErrorAlert message={error} />

        <LoanDetailsFields
          form={form}
          onChange={updateForm}
          stakeholders={stakeholders}
          loadingStakeholders={loadingStakeholders}
          isAdmin={isAdmin}
          user={user}
          customerOptions={customerOptions}
          selectedCustomerUnlisted={selectedCustomerUnlisted}
          stakeholderPlaceholder={stakeholderPlaceholder}
          customerPlaceholder={customerPlaceholder}
          customerMode={customerMode}
          newCustomer={newCustomer}
          onCustomerModeChange={updateCustomerMode}
          onNewCustomerChange={updateNewCustomer}
        />

        <GuarantorsFieldArray
          values={guarantors}
          guarantorOptions={guarantorOptions}
          loadingStakeholders={loadingStakeholders}
          guarantorPlaceholder={guarantorPlaceholder}
          onChange={updateGuarantor}
          onAdd={addGuarantor}
          onRemove={removeGuarantor}
        />

        <CollateralsFieldArray
          values={collaterals}
          onChange={updateCollateral}
          onAdd={addCollateral}
          onRemove={removeCollateral}
        />
      </CardContent>

      <CardFooter>
        <Button type="submit" className="w-full">
          {submitLabel}
        </Button>
      </CardFooter>
    </form>
  );
}
