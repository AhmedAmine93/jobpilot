import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Ui } from '../core/ui';
import { KIT } from './kit';

@Component({
  imports: [KIT],
  template: `<button [jpAct]="run">Agir</button>
    <select [jpSelect]="choices()" blank="Tous" [(value)]="value"></select>
    <a [href]="url | safe">lien</a>
    <div [jpRow]="title"></div>`,
})
class Host {
  calls = 0;
  release: () => void = () => undefined;
  fail = false;
  readonly choices = signal<string[]>(['a', 'b']);
  readonly value = signal('b');
  url = 'javascript:alert(1)';
  title = '<img src=x onerror=alert(1)>';
  run = async (): Promise<void> => {
    this.calls++;
    if (this.fail) throw new Error('Refus du serveur');
    await new Promise<void>((resolve) => (this.release = resolve));
  };
}

describe('éléments communs', () => {
  const setup = async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    return { fixture, host: fixture.componentInstance, element, button: element.querySelector('button')! };
  };

  it('un double clic ne lance qu’une action', async () => {
    const { fixture, host, button } = await setup();
    button.click();
    button.click();
    await fixture.whenStable();
    expect(host.calls).toBe(1);
    expect(button.getAttribute('aria-disabled')).toBe('true');
    host.release();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    expect(button.getAttribute('aria-disabled')).toBeNull();
  });
  it('une erreur est affichée et le bouton redevient utilisable', async () => {
    const { fixture, host, button } = await setup();
    host.fail = true;
    button.click();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    expect(TestBed.inject(Ui).message()).toEqual({ text: 'Refus du serveur', error: true });
    expect(button.getAttribute('aria-disabled')).toBeNull();
  });
  it('la liste garde sa valeur quand les choix arrivent après', async () => {
    const { fixture, host, element } = await setup();
    const select = element.querySelector('select')!;
    expect(select.value).toBe('b');
    host.choices.set(['b', 'c']);
    await fixture.whenStable();
    expect(select.value).toBe('b');
    select.value = '';
    select.dispatchEvent(new Event('change'));
    expect(host.value()).toBe('');
  });
  it('un lien dangereux et un texte piégé restent inertes', async () => {
    const { element } = await setup();
    expect(element.querySelector('a')!.getAttribute('href')).toBe('#');
    expect(element.querySelector('img')).toBeNull();
    expect(element.querySelector('strong')!.textContent).toContain('<img');
  });
});
