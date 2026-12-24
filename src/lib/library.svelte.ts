/** Counts changes to the library made on this device, so that open screens load again. */
class Library {
	version = $state(0);

	changed() {
		this.version++;
	}
}

export const library = new Library();
