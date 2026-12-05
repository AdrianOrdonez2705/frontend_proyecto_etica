<template>
  <div class="campo-contrasenia">
    <label :for="id">{{ label }}</label>
    <div class="password-wrapper">
      <input
        :id="id"
        :value="modelValue"
        :type="visible ? 'text' : 'password'"
        :autocomplete="autocomplete"
        :aria-describedby="mostrarRequisitos ? `${id}-requisitos` : undefined"
        @input="$emit('update:modelValue', $event.target.value)"
      />
      <button
        type="button"
        class="toggle-password"
        :aria-label="visible ? 'Ocultar contraseña' : 'Mostrar contraseña'"
        :aria-pressed="visible"
        @click="visible = !visible"
      >
        <Icon
          :iconName="visible ? 'visibility_off' : 'visibility'"
          iconColor="var(--color-text-muted)"
        />
      </button>
    </div>

    <ul
      v-if="mostrarRequisitos"
      :id="`${id}-requisitos`"
      class="requisitos"
      aria-live="polite"
    >
      <li
        v-for="item in requisitos"
        :key="item.regla"
        :class="item.cumple ? 'cumple' : 'pendiente'"
      >
        <span class="marca" aria-hidden="true">{{ item.cumple ? "✓" : "✗" }}</span>
        <span>{{ item.regla }}</span>
        <span class="sr-only">{{ item.cumple ? "(cumplido)" : "(pendiente)" }}</span>
      </li>
    </ul>
  </div>
</template>

<script setup>
import { computed, ref } from "vue";
import Icon from "./Icon.vue";
import { POLITICA_POR_DEFECTO, validarContrasenia } from "@/utils/politicaContrasenia";

let contador = 0;

const props = defineProps({
  modelValue: { type: String, default: "" },
  label: { type: String, required: true },
  autocomplete: { type: String, default: "new-password" },
  mostrarRequisitos: { type: Boolean, default: false },
  politica: { type: Object, default: () => POLITICA_POR_DEFECTO },
});

defineEmits(["update:modelValue"]);

const id = `campo-contrasenia-${++contador}-${Math.random().toString(36).slice(2, 7)}`;
const visible = ref(false);
const requisitos = computed(() => validarContrasenia(props.modelValue, props.politica));
</script>

<style scoped>
.campo-contrasenia {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
}

label {
  font-size: var(--text-sm);
  font-weight: 500;
  color: var(--color-text-secondary);
}

.password-wrapper {
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
}

.password-wrapper input {
  width: 100%;
  height: 40px;
  padding: 0 48px 0 var(--space-3);
  background: var(--color-surface);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
  font-size: var(--text-sm);
  color: var(--color-text);
  box-shadow: var(--shadow-xs);
  transition: border-color var(--transition), box-shadow var(--transition);
}

.password-wrapper input:focus {
  outline: none;
  border-color: var(--color-primary);
  box-shadow: var(--focus-ring);
}

.toggle-password {
  position: absolute;
  right: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  padding: 0;
  background: transparent;
  border: none;
  border-radius: var(--radius-sm);
  cursor: pointer;
  user-select: none;
  transition: background-color var(--transition);
}

.toggle-password:hover {
  background: var(--color-surface-hover);
}

.toggle-password :deep(svg) {
  width: 20px;
  height: 20px;
  display: block;
}

.requisitos {
  list-style: none;
  margin: var(--space-1) 0 0;
  padding: 0;
  display: grid;
  gap: 2px;
  font-size: var(--text-sm);
}

.requisitos li {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.marca {
  width: 1em;
  font-weight: 700;
  text-align: center;
}

.cumple {
  color: var(--color-success, #1f7a3a);
}

.pendiente {
  color: var(--color-text-muted);
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
</style>
