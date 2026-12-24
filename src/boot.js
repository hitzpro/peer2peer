if (process.argv.includes('--agent')) require('./agent/main');
else require('./main');