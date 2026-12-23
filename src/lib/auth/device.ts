/** A name such as "Firefox on Windows" for the list of devices. */
export function deviceName(ua = navigator.userAgent): string {
	const pick = (options: [RegExp, string][]) => options.find(([test]) => test.test(ua))?.[1];
	const browser = pick([[/Edg/, 'Edge'], [/SamsungBrowser/, 'Samsung Internet'], [/OPR\//, 'Opera'],
		[/Firefox/, 'Firefox'], [/Chrome/, 'Chrome'], [/Safari/, 'Safari']]);
	const system = pick([[/Android/, 'Android'], [/iPhone|iPad/, 'iOS'], [/Windows/, 'Windows'],
		[/Mac OS/, 'macOS'], [/CrOS/, 'ChromeOS'], [/Linux/, 'Linux']]);
	return [browser ?? 'Browser', system].filter(Boolean).join(' on ');
}
