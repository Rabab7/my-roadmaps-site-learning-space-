import '@angular/compiler';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createEnvironmentInjector,
  EnvironmentInjector,
  runInInjectionContext,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TrackerStoreService } from '../src/app/core/services/tracker-store.service';
import { StudentAuthPageComponent } from '../src/app/features/auth/student-auth-page.component';

function createTestHarness(options?: {
  configured?: boolean;
  registrationEnabled?: boolean;
  publicSettingsStatus?: 'ok' | 'table_missing' | 'service_role_missing' | 'query_error' | null;
  signUpImpl?: (
    email: string,
    password: string,
    fullName: string,
  ) => Promise<{ error: string | null; needsConfirmation: boolean }>;
}) {
  const configured = signal(options?.configured ?? true);
  const configLoading = signal(false);
  const registrationEnabled = signal(options?.registrationEnabled ?? true);
  const publicSettingsStatus = signal(options?.publicSettingsStatus ?? 'ok');
  const sessionExpired = signal(false);
  const user = signal(null);

  let signUpCallCount = 0;
  let refreshCallCount = 0;

  const mockStore = {
    supabase: {
      configured,
      configLoading,
      registrationEnabled,
      publicSettingsStatus,
      sessionExpired,
      user,
      initialize: async () => {},
      refreshPublicSettings: async () => {
        refreshCallCount++;
      },
      signUp: async (email: string, password: string, fullName: string) => {
        signUpCallCount++;
        if (options?.signUpImpl) {
          return options.signUpImpl(email, password, fullName);
        }
        return { error: null, needsConfirmation: true };
      },
    },
    toggleTheme: () => {},
    showToast: () => {},
  };

  const mockRoute = {
    snapshot: {
      data: { mode: 'register' },
      queryParamMap: {
        get: () => null,
      },
    },
  };

  const mockRouter = {
    navigateByUrl: async () => true,
  };

  const rootInjector = createEnvironmentInjector([], {
    get: () => null,
  } as unknown as EnvironmentInjector);

  const envInjector = createEnvironmentInjector(
    [
      { provide: TrackerStoreService, useValue: mockStore },
      { provide: ActivatedRoute, useValue: mockRoute },
      { provide: Router, useValue: mockRouter },
    ],
    rootInjector,
  );

  const component = runInInjectionContext(envInjector, () => new StudentAuthPageComponent());
  component.ngOnInit();

  return {
    component,
    configured,
    registrationEnabled,
    publicSettingsStatus,
    getSignUpCallCount: () => signUpCallCount,
    getRefreshCallCount: () => refreshCallCount,
    destroy: () => envInjector.destroy(),
  };
}

test('Student Sign Up: button stays disabled when required fields are missing or invalid, and enables when valid', () => {
  const harness = createTestHarness({ configured: true, registrationEnabled: true });
  const { component } = harness;

  try {
    // Initially empty -> disabled
    assert.equal(component.mode(), 'register');
    assert.equal(component.registerSubmitDisabled(), true);

    // Whitespace-only fullName stays invalid/disabled
    component.registerForm.setValue({
      fullName: '   ',
      email: 'salma@example.com',
      password: 'Password123',
      confirmPassword: 'Password123',
    });
    assert.equal(component.registerForm.invalid, true);
    assert.equal(component.registerSubmitDisabled(), true);

    // Invalid email stays invalid/disabled
    component.registerForm.setValue({
      fullName: 'Salma Hassan',
      email: 'not-an-email',
      password: 'Password123',
      confirmPassword: 'Password123',
    });
    assert.equal(component.registerForm.invalid, true);
    assert.equal(component.registerSubmitDisabled(), true);

    // Short password (< 6) stays invalid/disabled
    component.registerForm.setValue({
      fullName: 'Salma Hassan',
      email: 'salma@example.com',
      password: '12345',
      confirmPassword: '12345',
    });
    assert.equal(component.registerForm.invalid, true);
    assert.equal(component.registerSubmitDisabled(), true);

    // Mismatched confirmPassword stays invalid/disabled
    component.registerForm.setValue({
      fullName: 'Salma Hassan',
      email: 'salma@example.com',
      password: 'Password123',
      confirmPassword: 'DifferentPassword',
    });
    assert.equal(component.registerForm.invalid, true);
    assert.equal(component.registerSubmitDisabled(), true);

    // All valid required fields -> button becomes enabled
    component.registerForm.setValue({
      fullName: 'Salma Hassan',
      email: 'salma@example.com',
      password: 'Password123',
      confirmPassword: 'Password123',
    });
    assert.equal(component.registerForm.valid, true);
    assert.equal(component.registerSubmitDisabled(), false);
  } finally {
    harness.destroy();
  }
});

test('Student Sign Up: submission disables button while loading, prevents duplicate submissions, and resets state', async () => {
  let resolveSignUp!: (value: { error: string | null; needsConfirmation: boolean }) => void;
  const harness = createTestHarness({
    configured: true,
    registrationEnabled: true,
    signUpImpl: () =>
      new Promise((resolve) => {
        resolveSignUp = resolve;
      }),
  });
  const { component } = harness;

  try {
    component.registerForm.setValue({
      fullName: 'Omar Tarek',
      email: 'omar@example.com',
      password: 'Password123',
      confirmPassword: 'Password123',
    });
    assert.equal(component.registerSubmitDisabled(), false);

    const firstSubmit = component.submitRegister();
    assert.equal(component.submitting(), true);
    assert.equal(component.registerSubmitDisabled(), true);

    // Attempt duplicate submission while in flight -> ignored
    await component.submitRegister();
    assert.equal(harness.getSignUpCallCount(), 1);

    resolveSignUp({ error: null, needsConfirmation: true });
    await firstSubmit;

    assert.equal(component.submitting(), false);
    assert.match(component.infoMsg(), /Account created/);
    // Form was reset after confirmation signup -> button returns to disabled
    assert.equal(component.registerSubmitDisabled(), true);
  } finally {
    harness.destroy();
  }
});

test('Student Sign Up: respects registrationEnabled=false even when all form fields are valid', async () => {
  const harness = createTestHarness({
    configured: true,
    registrationEnabled: false,
    publicSettingsStatus: 'ok',
  });
  const { component } = harness;

  try {
    component.registerForm.setValue({
      fullName: 'Nadia Adel',
      email: 'nadia@example.com',
      password: 'Password123',
      confirmPassword: 'Password123',
    });
    assert.equal(component.registerForm.valid, true);
    assert.equal(component.registerSubmitDisabled(), true);

    await component.submitRegister();
    assert.equal(harness.getSignUpCallCount(), 0);
    assert.match(component.errorMsg(), /currently closed/i);
  } finally {
    harness.destroy();
  }
});

test('Student Sign Up: distinguishes settings query_error from admin-closed registration', async () => {
  const harness = createTestHarness({
    configured: true,
    registrationEnabled: false,
    publicSettingsStatus: 'query_error',
  });
  const { component } = harness;

  try {
    component.registerForm.setValue({
      fullName: 'Karim Mansour',
      email: 'karim@example.com',
      password: 'Password123',
      confirmPassword: 'Password123',
    });
    assert.equal(component.registerSubmitDisabled(), true);

    await component.submitRegister();
    assert.equal(harness.getSignUpCallCount(), 0);
    assert.match(component.errorMsg(), /could not be verified/i);
  } finally {
    harness.destroy();
  }
});
