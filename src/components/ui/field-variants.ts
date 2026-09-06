import { cva, type VariantProps } from "class-variance-authority"

/**
 * Ported from the React field.tsx. Only the five parts the auth forms actually
 * use were carried over (Field, FieldGroup, FieldLabel, FieldDescription,
 * FieldSeparator); FieldSet, FieldLegend, FieldContent, FieldTitle and
 * FieldError had no callers and were dropped rather than ported.
 */
export const fieldVariants = cva(
  "group/field flex w-full gap-3 data-[invalid=true]:text-destructive",
  {
    variants: {
      orientation: {
        vertical: "flex-col [&>*]:w-full [&>.sr-only]:w-auto",
        horizontal:
          "flex-row items-center [&>[data-slot=field-label]]:flex-auto has-[>[data-slot=field-content]]:items-start",
        responsive:
          "flex-col [&>*]:w-full [&>.sr-only]:w-auto @md/field-group:flex-row @md/field-group:items-center @md/field-group:[&>*]:w-auto @md/field-group:[&>[data-slot=field-label]]:flex-auto",
      },
    },
    defaultVariants: {
      orientation: "vertical",
    },
  }
)

export type FieldVariants = VariantProps<typeof fieldVariants>
