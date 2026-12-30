import React from 'react';
import {
  ControlProps,
  isStringControl,
  RankedTester,
  rankWith,
} from '@jsonforms/core';
import { withJsonFormsControlProps } from '@jsonforms/react';
import Close from '@mui/icons-material/Close';
import {
  IconButton,
  InputAdornment,
  FilledInput,
  Input as StandardInput,
  OutlinedInput,
} from '@mui/material';
import { useInputVariant } from '@jsonforms/material-renderers';
import QuestionShell from '../components/QuestionShell';
import { useFormContext } from '../App';
import {
  resolveControlDescription,
  resolveControlLabel,
} from '../utils/controlDisplayText';
import { useClearOnHide } from './useClearOnHide';

const variants = {
  standard: StandardInput,
  filled: FilledInput,
  outlined: OutlinedInput,
};

const TextField = (props: ControlProps) => {
  const Input = variants[useInputVariant() ?? 'outlined'];
  const { keyboardEnterKeyHint } = useFormContext();
  const { uischema, schema, errors, required, path, data, handleChange } =
    props;

  // An older JSON Forms update can arrive in the same render as the next
  // keystroke. Keep the pending text authoritative until its own write.
  const [draft, setDraft] = React.useState<string>();
  const pending = React.useRef<
    { timer: ReturnType<typeof setTimeout>; write: () => void } | undefined
  >(undefined);
  const cancel = React.useCallback(() => {
    clearTimeout(pending.current?.timer);
    pending.current = undefined;
  }, []);
  const flush = React.useCallback(() => {
    const write = pending.current?.write;
    cancel();
    write?.();
  }, [cancel]);

  // A page jump can unmount an editor without a blur event. A hidden
  // answer, on the other hand, must never be written back.
  React.useLayoutEffect(() => flush, [flush]);
  React.useLayoutEffect(() => {
    if (props.visible === false) cancel();
  }, [props.visible, cancel]);
  useClearOnHide(props);
  if (props.visible === false) {
    if (draft !== undefined) setDraft(undefined);
    return null;
  }

  const edit = (text: string) => {
    cancel();
    setDraft(text);
    pending.current = {
      timer: setTimeout(flush, 300),
      write: () => handleChange(path, text === '' ? undefined : text),
    };
  };

  const title = resolveControlLabel(props);
  const description = resolveControlDescription(props) ?? schema?.description;
  const isRequired = Boolean(
    (uischema as { options?: { required?: boolean } })?.options?.required ??
    required,
  );
  const errorStr = Array.isArray(errors)
    ? errors.filter(Boolean).join(', ')
    : errors || null;
  const isValid = !errorStr;
  const autoFocus =
    (uischema as { options?: { autoFocus?: boolean } })?.options?.autoFocus ===
    true;
  const options = { ...props.config, ...uischema.options };
  const uiOptions = (
    uischema as {
      options?: {
        multi?: boolean;
        minRows?: number;
        rows?: number;
        maxRows?: number;
      };
    }
  )?.options;
  const multiline = options.multi === true;
  const minRows =
    typeof uiOptions?.minRows === 'number' ? uiOptions.minRows : undefined;
  const rows = typeof uiOptions?.rows === 'number' ? uiOptions.rows : undefined;
  const maxRows =
    typeof uiOptions?.maxRows === 'number' ? uiOptions.maxRows : undefined;

  const limit = schema?.maxLength;
  const value = draft ?? data ?? '';
  return (
    <QuestionShell
      title={title}
      description={description}
      required={isRequired}
      error={errorStr}>
      <Input
        id={props.id}
        disabled={!props.enabled}
        value={value}
        onChange={event => edit(event.target.value)}
        onBlur={() => {
          flush();
          setDraft(undefined);
        }}
        error={!isValid}
        type={options.format === 'password' ? 'password' : 'text'}
        multiline={multiline}
        minRows={rows == null ? minRows : undefined}
        maxRows={rows == null ? maxRows : undefined}
        rows={rows}
        autoFocus={autoFocus || options.focus}
        fullWidth={!options.trim || limit == null}
        endAdornment={
          props.enabled && value !== '' ? (
            <InputAdornment position="end">
              <IconButton
                aria-label="Clear input field"
                onClick={() => {
                  cancel();
                  setDraft(undefined);
                  handleChange(path, undefined);
                }}>
                <Close />
              </IconButton>
            </InputAdornment>
          ) : undefined
        }
        inputProps={{
          ...(options.restrict ? { maxLength: limit } : {}),
          ...(options.trim ? { size: limit } : {}),
          ...(keyboardEnterKeyHint
            ? { enterKeyHint: keyboardEnterKeyHint }
            : {}),
          ...(autoFocus
            ? {
                autoFocus: true,
                'data-formplayer-autofocus': 'true',
              }
            : {}),
        }}
      />
    </QuestionShell>
  );
};

const ShellInputControl = (props: ControlProps) => {
  return <TextField key={props.path} {...props} />;
};

export const shellInputControlTester: RankedTester = rankWith(
  2,
  isStringControl,
);

export default withJsonFormsControlProps(ShellInputControl);
