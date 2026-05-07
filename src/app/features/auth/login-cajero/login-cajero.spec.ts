import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LoginCajero } from './login-cajero';

describe('LoginCajero', () => {
  let component: LoginCajero;
  let fixture: ComponentFixture<LoginCajero>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LoginCajero],
    }).compileComponents();

    fixture = TestBed.createComponent(LoginCajero);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
