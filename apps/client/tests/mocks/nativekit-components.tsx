import { useState, type ReactNode } from "react";
import {
  Pressable,
  Text,
  TextInput,
  View,
  type TextProps,
  type TextInputProps,
  type ViewProps,
} from "react-native";

export function useNativeKitTheme() {
  return {
    colors: {
      canvas: "#ffffff",
      surface: "#ffffff",
      foreground: "#111111",
      inset: "#f5f5f5",
      muted: "#666666",
      primary: "#087f5b",
      onPrimary: "#ffffff",
      secondary: "#234238",
      onSecondary: "#184536",
      accent: "#fac65f",
      onAccent: "#0d3f33",
      border: "#dddddd",
      borderStrong: "#aaaaaa",
      overlay: "rgba(0, 0, 0, 0.4)",
    },
    spacing: { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 },
    radius: { md: 12, lg: 16, xl: 20, full: 999 },
    typography: {
      body: "System",
      heading: "System",
      label: "System",
      display: "System",
      mono: "monospace",
      numeric: "monospace",
    },
  };
}

export const useNativeKitMode = jest.fn(() => "light" as const);

function NativeKitButton({
  accessibilityLabel,
  children,
  disabled,
  leading,
  loading,
  onPress,
  variant,
}: {
  accessibilityLabel?: string;
  children: ReactNode;
  disabled?: boolean;
  leading?: ReactNode;
  loading?: boolean;
  onPress?: () => void;
  variant?: string;
}) {
  void variant;
  const busy = Boolean(disabled || loading);
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled: busy, busy: loading }}
      disabled={busy}
      onPress={onPress}
    >
      {leading}
      <Text>{children}</Text>
    </Pressable>
  );
}

export const Button = jest.fn(NativeKitButton);

export function IconButton({
  accessibilityLabel,
  disabled,
  icon,
  onPress,
  variant,
}: {
  accessibilityLabel: string;
  disabled?: boolean;
  icon: ReactNode;
  onPress?: () => void;
  variant?: string;
}) {
  void variant;
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
    >
      {icon}
    </Pressable>
  );
}

export function Avatar({
  accessibilityLabel,
  name,
}: {
  accessibilityLabel?: string;
  name: string;
  size?: number;
  shape?: string;
  tone?: string;
}) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.slice(0, 1))
    .join("")
    .toLocaleUpperCase();
  return (
    <View accessibilityLabel={accessibilityLabel} accessibilityRole="image">
      <Text>{initials}</Text>
    </View>
  );
}

export interface PersonDisplay {
  id: string;
  name: string;
  subtitle?: string;
  roleLabel?: string;
  disabled?: boolean;
}

export function PersonCard({
  action,
  description,
  onPress,
  person,
  selected,
}: {
  action?: ReactNode;
  description?: string;
  onPress?: (person: PersonDisplay) => void;
  person: PersonDisplay;
  selected?: boolean;
}) {
  const accessibilityLabel = [
    person.name,
    person.subtitle,
    person.roleLabel,
    description,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityState={{ disabled: person.disabled, selected }}
      disabled={person.disabled}
      onPress={() => onPress?.(person)}
    >
      <Text>{person.name}</Text>
      {person.subtitle ? <Text>{person.subtitle}</Text> : null}
      {person.roleLabel ? <Text>{person.roleLabel}</Text> : null}
      {description ? <Text>{description}</Text> : null}
      {action}
    </Pressable>
  );
}

export function AvatarGroup({
  people,
}: {
  people: readonly PersonDisplay[];
  maxVisible?: number;
  size?: number;
  overlap?: number;
  onPersonPress?: (person: PersonDisplay) => void;
  onOverflowPress?: () => void;
}) {
  return (
    <View accessibilityLabel={`${people.length} selected people`}>
      {people.map((person) => <Text key={person.id}>{person.name}</Text>)}
    </View>
  );
}

export function PeopleDirectory({
  emptyMessage = "No matching people",
  onPersonPress,
  onQueryChange,
  onSelectionChange,
  people,
  query,
  selectedIds,
}: {
  people: readonly PersonDisplay[];
  query: string;
  onQueryChange: (value: string) => void;
  onPersonPress?: (person: PersonDisplay) => void;
  emptyMessage?: string;
  selectedIds?: readonly string[];
  onSelectionChange?: (ids: string[]) => void;
}) {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const visiblePeople = normalizedQuery
    ? people.filter((person) =>
        [person.name, person.subtitle, person.roleLabel].some((value) =>
          value?.toLocaleLowerCase().includes(normalizedQuery),
        ),
      )
    : people;
  return (
    <View>
      <TextField
        label="Search people"
        value={query}
        onChangeText={onQueryChange}
        placeholder="Search name or role"
      />
      {visiblePeople.length ? visiblePeople.map((person) => (
        <PersonCard
          key={person.id}
          person={person}
          selected={selectedIds?.includes(person.id)}
          onPress={(selectedPerson) => {
            if (selectedIds && onSelectionChange) {
              onSelectionChange(
                selectedIds.includes(selectedPerson.id)
                  ? selectedIds.filter((id) => id !== selectedPerson.id)
                  : [...selectedIds, selectedPerson.id],
              );
            } else {
              onPersonPress?.(selectedPerson);
            }
          }}
        />
      )) : <Text>{emptyMessage}</Text>}
    </View>
  );
}

export function ListItem({
  disabled,
  leading,
  onPress,
  subtitle,
  title,
  trailing,
}: {
  disabled?: boolean;
  leading?: ReactNode;
  onPress?: () => void;
  subtitle?: string;
  title: string;
  trailing?: ReactNode;
}) {
  return (
    <Pressable
      accessibilityLabel={title}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
    >
      {leading}
      <Text>{title}</Text>
      {subtitle ? <Text>{subtitle}</Text> : null}
      {trailing}
    </Pressable>
  );
}

export function FloatingActionMenu({
  accessibilityLabel,
  actions,
  title,
}: {
  accessibilityLabel: string;
  actions: readonly {
    description?: string;
    disabled?: boolean;
    id: string;
    label: string;
    onPress: () => void;
  }[];
  title: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        accessibilityLabel={accessibilityLabel}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(true)}
      >
        <Text>+</Text>
      </Pressable>
      {open ? (
        <View accessibilityLabel={`${title} menu`}>
          <Text>{title}</Text>
          {actions.map((action) => (
            <Pressable
              accessibilityLabel={action.label}
              accessibilityHint={action.description}
              accessibilityRole="button"
              accessibilityState={{ disabled: action.disabled }}
              disabled={action.disabled}
              key={action.id}
              onPress={() => {
                setOpen(false);
                action.onPress();
              }}
            >
              <Text>{action.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </>
  );
}

export function Dialog({
  cancelLabel = "Cancel",
  confirmLabel = "Confirm",
  message,
  onClose,
  onConfirm,
  title,
  visible,
}: {
  cancelLabel?: string;
  confirmLabel?: string;
  message?: string;
  onClose: () => void;
  onConfirm?: () => void;
  title: string;
  visible: boolean;
}) {
  if (!visible) return null;
  return (
    <View accessibilityRole="alert" accessibilityLabel={title}>
      <Text>{title}</Text>
      {message ? <Text>{message}</Text> : null}
      <Pressable
        accessibilityLabel={cancelLabel}
        accessibilityRole="button"
        onPress={onClose}
      >
        <Text>{cancelLabel}</Text>
      </Pressable>
      {onConfirm ? (
        <Pressable
          accessibilityLabel={confirmLabel}
          accessibilityRole="button"
          onPress={onConfirm}
        >
          <Text>{confirmLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function AdaptiveShell({
  children,
  header,
  navigation,
}: {
  children: ReactNode;
  header?: ReactNode;
  navigation: ReactNode;
  navigationRail?: ReactNode;
}) {
  return (
    <View>
      {header}
      {children}
      {navigation}
    </View>
  );
}

export function NavigationBar({
  featuredKey,
  featuredTone = "primary",
  items,
  onChange,
  value,
}: {
  items: readonly {
    key: string;
    label: string;
    icon?: ReactNode | ((active: boolean) => ReactNode);
  }[];
  featuredKey?: string;
  featuredTone?: "primary" | "accent";
  onChange: (value: string) => void;
  value: string;
}) {
  return (
    <View accessibilityRole="tablist">
      {items.map((item) => {
        const selected = item.key === value;
        const featured = item.key === featuredKey;
        const icon = typeof item.icon === "function" ? item.icon(selected) : item.icon;
        return (
          <Pressable
            accessibilityLabel={item.label}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            key={item.key}
            onPress={() => onChange(item.key)}
            testID={featured ? `navigation-feature-${featuredTone}` : undefined}
          >
            {icon}
            <Text>{item.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function BottomSheet({
  children,
  footer,
  onClose,
  size = "auto",
  title,
  visible,
}: {
  children: ReactNode;
  footer?: ReactNode;
  title?: string;
  visible: boolean;
  size?: "auto" | "half" | "large" | "full";
  onClose: () => void;
}) {
  if (!visible) return null;
  return (
    <View
      accessibilityViewIsModal
      accessibilityLabel={title}
      testID={`bottom-sheet-${size}`}
    >
      {title ? <Text>{title}</Text> : null}
      <Pressable
        accessibilityLabel="Close bottom sheet"
        accessibilityRole="button"
        onPress={onClose}
      >
        <Text>Close</Text>
      </Pressable>
      {children}
      {footer ? <View accessibilityLabel="Bottom sheet actions">{footer}</View> : null}
    </View>
  );
}

export function AnimatedProgressBar({
  accessibilityLabel,
  max = 100,
  value,
}: {
  accessibilityLabel?: string;
  max?: number;
  value: number;
}) {
  return (
    <View
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max, now: value }}
    />
  );
}

export function SlideIn({ children }: { children: ReactNode }) {
  return <View>{children}</View>;
}

export function MetricCard({
  helper,
  label,
  value,
}: {
  helper?: string;
  label: string;
  value: string;
}) {
  return (
    <View>
      <Text>{label}</Text>
      <Text>{value}</Text>
      {helper ? <Text>{helper}</Text> : null}
    </View>
  );
}

export function SectionHeader({
  description,
  title,
}: {
  description?: string;
  title: string;
}) {
  return (
    <View>
      <Text accessibilityRole="header">{title}</Text>
      {description ? <Text>{description}</Text> : null}
    </View>
  );
}

export function WelcomeScreen({
  brand,
  description,
  eyebrow,
  footer,
  onPrimaryAction,
  onSecondaryAction,
  primaryActionLabel,
  secondaryActionLabel,
  title,
}: {
  brand?: { name?: string };
  description: string;
  eyebrow?: string;
  footer?: ReactNode;
  onPrimaryAction: () => void;
  onSecondaryAction?: () => void;
  primaryActionLabel: string;
  secondaryActionLabel: string;
  title: string;
}) {
  return (
    <View>
      <Text>{brand?.name}</Text>
      <Text>{eyebrow}</Text>
      <Text accessibilityRole="header">{title}</Text>
      <Text>{description}</Text>
      <Pressable accessibilityRole="button" onPress={onPrimaryAction}>
        <Text>{primaryActionLabel}</Text>
      </Pressable>
      {onSecondaryAction ? (
        <Pressable accessibilityRole="button" onPress={onSecondaryAction}>
          <Text>{secondaryActionLabel}</Text>
        </Pressable>
      ) : null}
      {footer}
    </View>
  );
}

export function TextField({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View>
      <Text>{label}</Text>
      <TextInput accessibilityLabel={label} {...props} />
    </View>
  );
}

export function SelectField({
  label,
  options,
  value,
  onChange,
  disabled,
  placeholder = "Select an option",
}: {
  label: string;
  options: readonly { value: string; label: string; description?: string; disabled?: boolean }[];
  value: string | null;
  onChange: (value: string | null) => void;
  disabled?: boolean;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);
  const selectedLabel = selected?.label ?? placeholder;
  return (
    <View>
      <Text>{label}</Text>
      <Pressable
        accessibilityLabel={`${label}: ${selectedLabel}`}
        accessibilityRole="button"
        accessibilityState={{ disabled, expanded: open }}
        disabled={disabled}
        onPress={() => setOpen(true)}
      >
        <Text>{selectedLabel}</Text>
      </Pressable>
      {open ? options.map((option) => (
        <Pressable
          key={option.value}
          accessibilityLabel={option.label}
          accessibilityRole="radio"
          accessibilityState={{ selected: option.value === value, disabled: option.disabled }}
          disabled={option.disabled}
          onPress={() => {
            onChange(option.value);
            setOpen(false);
          }}
        >
          <Text>{option.label}</Text>
          {option.description ? <Text>{option.description}</Text> : null}
        </Pressable>
      )) : null}
    </View>
  );
}

export function SwitchField({
  description,
  disabled,
  label,
  onValueChange,
  value,
}: {
  description?: string;
  disabled?: boolean;
  label: string;
  onValueChange: (value: boolean) => void;
  value: boolean;
}) {
  return (
    <View>
      {description ? <Text>{description}</Text> : null}
      <Pressable
        accessibilityLabel={label}
        accessibilityRole="switch"
        accessibilityState={{ checked: value, disabled }}
        disabled={disabled}
        onPress={() => onValueChange(!value)}
      >
        <Text>{label}</Text>
      </Pressable>
    </View>
  );
}

export function PasswordField({
  label,
  ...props
}: TextInputProps & { label: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <View>
      <Text>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        secureTextEntry={!visible}
        {...props}
      />
      <Pressable
        accessibilityLabel={visible ? "Hide password" : "Show password"}
        accessibilityRole="button"
        accessibilityState={{ expanded: visible, disabled: props.editable === false }}
        disabled={props.editable === false}
        onPress={() => setVisible(!visible)}
      >
        <Text>{visible ? "Hide" : "Show"}</Text>
      </Pressable>
    </View>
  );
}

export function OTPInput({
  disabled,
  label,
  onChange,
  value,
}: {
  disabled?: boolean;
  label: string;
  length?: number;
  onChange: (value: string) => void;
  value: string;
}) {
  return (
    <View>
      <Text>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        editable={!disabled}
        keyboardType="number-pad"
        maxLength={6}
        onChangeText={onChange}
        value={value}
      />
    </View>
  );
}

export const TOTPInput = OTPInput;

export function RadioGroup({
  label,
  onChange,
  options,
  value,
}: {
  label: string;
  onChange: (value: string) => void;
  options: readonly { description?: string; label: string; value: string }[];
  value: string;
}) {
  return (
    <View accessibilityLabel={label} accessibilityRole="radiogroup">
      <Text>{label}</Text>
      {options.map((option) => (
        <Pressable
          accessibilityRole="radio"
          accessibilityState={{ selected: value === option.value }}
          key={option.value}
          onPress={() => onChange(option.value)}
        >
          <Text>{option.label}</Text>
          {option.description ? <Text>{option.description}</Text> : null}
        </Pressable>
      ))}
    </View>
  );
}

export function CheckboxField({
  checked,
  description,
  disabled,
  label,
  onChange,
}: {
  checked: boolean;
  description?: string;
  disabled?: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={() => onChange(!checked)}
    >
      <Text>{label}</Text>
      {description ? <Text>{description}</Text> : null}
    </Pressable>
  );
}

export function InlineAlert({
  message,
  title,
  tone,
}: {
  message: string;
  title?: string;
  tone?: string;
}) {
  void tone;
  return (
    <View accessibilityRole="alert">
      {title ? <Text>{title}</Text> : null}
      <Text>{message}</Text>
    </View>
  );
}

export function Card({
  accessibilityLabel,
  children,
  disabled,
  onPress,
  style,
  testID,
}: {
  accessibilityLabel?: string;
  children: ReactNode;
  disabled?: boolean;
  onPress?: () => void;
  padding?: string | 0;
  style?: ViewProps["style"];
  testID?: string;
  variant?: string;
}) {
  const content = <View style={style} testID={testID}>{children}</View>;
  return onPress ? (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
    >
      {content}
    </Pressable>
  ) : content;
}

export function Tabs({
  items,
  onChange,
  value,
  variant,
}: {
  items: readonly { disabled?: boolean; key: string; label: string }[];
  onChange: (value: string) => void;
  value: string;
  variant?: string;
}) {
  void variant;
  return (
    <View accessibilityRole="tablist">
      {items.map((item) => (
        <Pressable
          accessibilityLabel={item.label}
          accessibilityRole="tab"
          accessibilityState={{
            selected: item.key === value,
            disabled: item.disabled,
          }}
          disabled={item.disabled}
          key={item.key}
          onPress={() => onChange(item.key)}
        >
          <Text>{item.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function ToggleGroup({
  disabled,
  items,
  label,
  onChange,
  value,
}: {
  disabled?: boolean;
  items: readonly {
    description?: string;
    disabled?: boolean;
    id: string;
    label: string;
  }[];
  label: string;
  onChange: (value: string) => void;
  value: string;
}) {
  return (
    <View accessibilityLabel={label} accessibilityRole="radiogroup">
      {items.map((item) => {
        const blocked = disabled || item.disabled;
        return (
          <Pressable
            accessibilityHint={item.description}
            accessibilityLabel={item.label}
            accessibilityRole="radio"
            accessibilityState={{
              disabled: blocked,
              selected: item.id === value,
            }}
            disabled={blocked}
            key={item.id}
            onPress={() => onChange(item.id)}
          >
            <Text>{item.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Divider() {
  return <View />;
}

export function ProgressBar({ value, max = 100 }: { value: number; max?: number }) {
  return (
    <View accessibilityValue={{ min: 0, max: 100, now: (value / max) * 100 }}>
      <View />
    </View>
  );
}

export function Surface({
  children,
  level,
  padding,
  radius,
  ...props
}: ViewProps & {
  children?: ReactNode;
  level?: string;
  padding?: string | 0;
  radius?: string;
}) {
  void level;
  void padding;
  void radius;
  return <View {...props}>{children}</View>;
}

export function LoadingScreen({ title }: { title?: string }) {
  return (
    <View accessibilityRole="progressbar">
      <Text>{title ?? "Loading"}</Text>
    </View>
  );
}

export function StateCard({
  actionLabel,
  onAction,
  message,
  title,
}: {
  actionLabel?: string;
  message?: string;
  onAction?: () => void;
  state: string;
  title?: string;
}) {
  return (
    <View>
      {title ? <Text>{title}</Text> : null}
      {message ? <Text>{message}</Text> : null}
      {actionLabel && onAction ? (
        <Pressable accessibilityRole="button" onPress={onAction}>
          <Text>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function NKText({
  children,
  ...props
}: {
  children: ReactNode;
  tone?: string;
  variant?: string;
} & TextProps) {
  return <Text {...props}>{children}</Text>;
}

export function BrandLogo() {
  return <View accessible accessibilityRole="image" accessibilityLabel="Undugu Vero logo" />;
}

export function BrandHeader({
  identity,
}: {
  identity?: { name: string; tagline?: string };
}) {
  return (
    <View>
      <Text>{identity?.name ?? "Undugu Vero"}</Text>
      {identity?.tagline ? <Text>{identity.tagline}</Text> : null}
    </View>
  );
}

export function Accordion({
  children,
  onOpenChange,
  open,
  title,
}: {
  children: ReactNode;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  title: string;
}) {
  return (
    <View>
      <Pressable
        accessibilityLabel={title}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => onOpenChange(!open)}
      >
        <Text>{title}</Text>
      </Pressable>
      {open ? children : null}
    </View>
  );
}
