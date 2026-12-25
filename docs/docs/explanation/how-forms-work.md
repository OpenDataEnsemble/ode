---
sidebar_position: 3
---

# How forms work

This page explains what an ODE form is made of and why Formplayer supports only part of JSON Schema and JSON Forms. To build a form step by step, see [Form design](/docs/guides/form-design). For every supported field and option, see [Form specifications](/docs/reference/form-specifications).

## The parts of a form

Understanding the mental model of forms in ODE is essential for effective form design.

### What is a "Form" in ODE?

A form in ODE is a structured data collection interface that consists of:

- **JSON Schema**: Defines what data can be collected, its structure, types, and validation rules
- **UI Schema**: Defines how the form is presented to users, including layout, field ordering, and conditional visibility
- **Formplayer**: The rendering engine that interprets these schemas and creates the interactive form interface

### The Role of JSON Schema

JSON Schema serves as the **data contract** for your form:

- **Structure Definition**: Defines the shape of data (properties, types, nesting)
- **Validation Rules**: Enforces data quality (required fields, ranges, formats)
- **Type Safety**: Ensures data types match expectations (string, number, boolean, etc.)

JSON Schema follows the [JSON Schema Draft 7](https://json-schema.org/specification-links.html#draft-7) specification, but ODE Formplayer intentionally supports a **safe, predictable subset** of JSON Schema features.

### The Role of UI Schema

UI Schema (JSON Forms UI Schema) controls the **presentation layer**:

- **Layout**: How fields are arranged (vertical, horizontal, grouped, paginated)
- **Ordering**: The sequence in which fields appear
- **Conditional Logic**: When fields are shown or hidden
- **Field Configuration**: Labels, placeholders, and display options

For **multi-locale** forms, user-visible labels belong on `Control.label` in `ui.json` (with optional `translations`), not on `schema.json` `title`. See [Schema `title` vs UI `label`](/guides/form-translations#schema-title-vs-ui-label) in the form translations guide.

### The Role of Formplayer

Formplayer is the React-based rendering engine that:

- **Interprets Schemas**: Reads JSON Schema and UI Schema to understand form structure
- **Renders Components**: Creates interactive form elements (inputs, selects, media capture, etc.)
- **Validates Input**: Enforces schema validation rules in real-time
- **Manages State**: Tracks form data, validation errors, and user interactions

### Why ODE Supports a Subset of JSON Schema

**Key Message**: ODE Formplayer intentionally supports a safe, predictable subset of JSON Schema and JSON Forms to ensure:

1. **Reliability**: Forms work consistently across all devices and scenarios
2. **Performance**: Complex schema features don't slow down form rendering
3. **Predictability**: Form behavior is deterministic and easy to reason about
4. **Mobile Optimization**: Features work well in resource-constrained mobile environments

**Important**: Forms that use unsupported JSON Schema features may load but are **not guaranteed to work**. Always refer to the [Formplayer Supported Schema & UI Profile](/reference/formplayer#supported-schema--ui-profile) for the definitive list of supported features.
