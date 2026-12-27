/** The phone's bottom row while a song is loaded: either the player or the navigation has the room. */
class Dock {
	/** Whether the navigation is open and the player only a disc. Page changes leave it alone. */
	open = $state(false);
	/** The button that opens the navigation. It gets the focus back. */
	button = $state.raw<HTMLElement>();
}

export const dock = new Dock();
