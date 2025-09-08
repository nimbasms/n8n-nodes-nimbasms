// Setup Jest environnement pour les tests

function getVerbose(): boolean {
	// Utilisation de process.env sans variable globale interdite
	return process.env.VERBOSE === 'true';
}

const isVerbose = getVerbose();

// Configuration des mocks console pour les tests
const originalConsole = console;
(global as any).console = {
	...originalConsole,
	log: isVerbose ? originalConsole.log : jest.fn(),
	warn: isVerbose ? originalConsole.warn : jest.fn(),
	error: isVerbose ? originalConsole.error : jest.fn(),
	info: isVerbose ? originalConsole.info : jest.fn(),
	debug: isVerbose ? originalConsole.debug : jest.fn(),
};
